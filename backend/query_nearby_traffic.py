from datetime import datetime, timedelta, timezone
from database_connection import current_traffic_observations, historic_traffic_observations, current_weather_observations
import math
import math
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from database_connection import (current_traffic_observations, historic_traffic_observations)
scriptsDirectory = Path(__file__).resolve().parents[1] / "data-scripts" # we are going to fix this using Q6's approach since that seems to work
sys.path.insert(0, str(scriptsDirectory))
from segment_matching import candidate_matches

# helper for range in an observation
def observationRange(timestamps):
    values = [value for value in timestamps if value is not None]
    if not values:
        return None

    return {"oldest": min(values), "newest": max(values), "count": len(values)}


# Query 1: Nearby traffic conditions
def nearbyTrafficConditions(userLatitude, userLongitude, radiusMiles):
    for value in (userLatitude, userLongitude, radiusMiles):
            if (isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value)):
                raise ValueError("Coordinates and radius must be finite numbers!")

    if not ((-90 <= userLatitude <= 90) and (-180 <= userLongitude <= 180) and (0 < radiusMiles <= 50)): # checking bounds
        raise ValueError("Invalid coordinates or radius!")
    
    radiusRadians = radiusMiles/3958.8
    now = datetime.now(timezone.utc)
    #cutoff = now-timedelta(minutes=90) # skipping cutoff for the idea that we want them to exist regardless of time and date. Later we will check for staleness
    
    pipeline = [
        {
            "$match": {
                "coordinates": {
                    "$geoWithin": {
                        "$centerSphere": [
                            [userLongitude, userLatitude],
                            radiusRadians,
                        ]
                    }
                },
                "segmentID": {"$type": "number"},
                "vehicleCount": {"$type": "number", "$gte": 0},
                "timestamp": {"$lte": now},
            }
        },
        {
                    "$project": {
                        "_id": 1,
                        "segmentID": 1,
                        "roadname": 1,
                        "direction": 1,
                        "fromSegment": 1,
                        "toSegment": 1,
                        "coordinates": 1,
                        "startCoordinates": 1,
                        "endCoordinates": 1,
                        "vehicleCount": 1,
                        "timestamp": 1,
                    }
                },

        {
            "$sort": {"segmentID": 1, "timestamp": -1}
            },
        {
            "$group": {
                "_id": "$segmentID",
                "segment": {"$first": "$$ROOT"},
            }
        },
        {"$replaceRoot": {"newRoot": "$segment"}},
    ]

    segments = list(historic_traffic_observations.aggregate(pipeline,maxTimeMS=20000))

    docs = list(current_traffic_observations.aggregate([
    {"$match": { # get observations within the radius regardless of how old/stale it is
        "query_timestamp": {"$lte": now},
        "coordinates": {
            "$geoWithin": {
                "$centerSphere": [
                    [userLongitude, userLatitude],
                    radiusRadians+1000/6371000
                ]
            }
        },
    }},
    {"$sort": {"query_timestamp": -1,"_id": 1}}, # sort from newest to oldest
    {"$group": { # group by coords and keep the newest one
        "_id": "$coordinates.coordinates",
        "document": {"$first": "$$ROOT"}
    }},
    {"$replaceRoot": {"newRoot": "$document"}},
], maxTimeMS=20000, allowDiskUse=True))

    latestByPoint = {}
    for doc in docs:
        point = tuple(doc["coordinates"]["coordinates"])
        previous = latestByPoint.get(point)
    
        if (previous is None or (doc["query_timestamp"] > previous["query_timestamp"])):
            latestByPoint[point] =doc
    
    latestBySegment ={}
    unresolved =0

    results =[]
    for doc in latestByPoint.values():
            matches = candidate_matches(doc,segments)
            if not matches["candidateSegmentIDs"]: # default check to incremetn
                unresolved+=1
                continue
    
            for candidate in matches["segmentMatchCandidates"]:
                segmentID =candidate["segmentID"]
                previous = latestBySegment.get(segmentID)
    
                if ((previous is None) or (doc["query_timestamp"] > previous[0]["query_timestamp"])):
                    latestBySegment[segmentID] = (doc, candidate, matches["matchMethod"])


    for segment in segments:
        row = {
            "segmentID": segment["segmentID"],
            "roadname": segment.get("roadname"),
            "direction": segment.get("direction"),
            "fromSegment": segment.get("fromSegment"),
            "toSegment": segment.get("toSegment"),
            "coordinates": segment["coordinates"],
            "startCoordinates": segment.get("startCoordinates"),
            "endCoordinates": segment.get("endCoordinates"),
            "vehicleCount": segment["vehicleCount"],
            "historicalTimestamp": segment["timestamp"],
            "currentSpeedMph": None,
            "freeFlowSpeedMph": None,
            "trafficTimestamp": None,
            "trafficObservationID": None,
            "association": None,
            "matchMethod": None,
        }
        matched =latestBySegment.get(segment["segmentID"])
            
        if matched is not None:
            document, candidate, method = matched
            row.update({ # don't one line this. pain in the as to figure out why when debugging. ask me how I know
                "currentSpeedMph": document.get("currentSpeed"),
                "freeFlowSpeedMph": document.get("freeFlowSpeed"),
                "trafficTimestamp": document["query_timestamp"],
                "trafficObservationID": document["_id"],
                "association": candidate,
                "matchMethod": method,
            })
        results.append(row)

    results.sort(key=lambda row: row["segmentID"])
    return {
            "latitude": userLatitude,
            "longitude": userLongitude,
            "radiusMiles": radiusMiles,
            "asOf": now,
            "trafficMaxAgeMinutes": None, # was prev 90 for 90 mins. new implementation needs none
            "nearbySegmentCount": len(results),
            "trafficObservationsConsidered": len(latestByPoint),
            "unresolvedTrafficObservations": unresolved,
            "segmentsWithTrafficAssociation": sum(row["association"] is not None for row in results),
            "primaryObservationRange": observationRange([row["trafficTimestamp"] for row in results]),
            "standaloneObservationRange": observationRange([doc["query_timestamp"] for doc in latestByPoint.values()]),
            "trafficObservations": list(latestByPoint.values()),
            "results": results,
        }
