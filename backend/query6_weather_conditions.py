import math
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from database_connection import db
scripts_directory = Path(__file__).resolve().parents[1] / "data-scripts"
sys.path.insert(0, str(scripts_directory))
from segment_matching import candidate_matches # to avoid crashes on running this NEEDs to be placed after



def utc(value):
    if value.tzinfo is None: # default check
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def distanceMeters(first, second):
    lon1, lat1 = map(math.radians, first)
    lon2, lat2 = map(math.radians, second)
    value = ((math.sin((lat2-lat1)/2)**2) + (math.cos(lat1)*math.cos(lat2))*(math.sin((lon2-lon1)/2)**2))
    
    return (6371000*2*math.asin(math.sqrt(min(1,value)))) # earth radius


def trafficWeatherConditions(latitude, longitude, radiusMeters=5000, limit=10, *, sampleDocuments=None, asOf=None): # sampleDocs and asOf is for testing not calling
    for name, value, minimum, maximum in (("latitude", latitude, -90,90), ("longitude", longitude, -180,180), ("radiusMeters", radiusMeters, 1,50000)):
        if (isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not (minimum <= value <= maximum)): # default check 
            raise ValueError(f"{name} must be between {minimum} and {maximum}!")

    if isinstance(limit, bool) or not isinstance(limit, int):
        raise ValueError("Limit must be an integer!")
    
    if not (1 <= limit <= 100):
        raise ValueError("Limit must be between 1 and 100!")


    now = utc(asOf or datetime.now(timezone.utc))
    #trafficCutoff = now-timedelta(minutes=90) # like Q1 this is not needed in new implementation
    weatherMaxAge = timedelta(hours=3) 
    center = [longitude,latitude]

    segments = list(db["historic_traffic_observations"].aggregate([ # GET latest historic records for nearby segments
        {"$match": {
            "coordinates": {
                "$geoWithin": {
                    "$centerSphere": [center,(radiusMeters/6371000)]
                }
            },
            "timestamp": {"$lte": now},
            "segmentID": {"$type": "number"},
        }},
        {"$sort": {"segmentID": 1, "timestamp": -1}},
        {"$group": {
            "_id": "$segmentID",
            "document": {"$first": "$$ROOT"},
        }},
        {"$replaceRoot": {"newRoot": "$document"}},
        {"$project": {
            "_id": 0,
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
        }},
    ],maxTimeMS=20000))

    if sampleDocuments is None:
        docs = list(db["current_traffic_observations"].aggregate([
            {"$match": { # same reasoning as in query_nearby_traffic
                "query_timestamp": {"$lte": now},
                "coordinates": {
                    "$geoWithin": {
                        "$centerSphere": [
                            center, (radiusMeters+1000)/6371000
                        ]
                    }
                },
            }},
            {"$sort": {"query_timestamp": -1,"_id": 1}},
            {"$group": {
                "_id": "$coordinates.coordinates",
                "document": {"$first": "$$ROOT"}
            }},
            {"$replaceRoot": {"newRoot": "$document"}},
        ], maxTimeMS=20000,allowDiskUse=True))
    else:
        docs=list(sampleDocuments)


    latestByPoint = {} # keep fresh docs
    for doc in docs:
        timestamp = utc(doc["query_timestamp"])
        #if not (trafficCutoff <= timestamp <= now): # old implementaion 
        if timestamp>now:
            continue

        point = tuple(doc["coordinates"]["coordinates"])
        previous = latestByPoint.get(point)
        if (previous is None or timestamp > utc(previous["query_timestamp"])):
            latestByPoint[point] = doc

    docs = list(latestByPoint.values())
    earliest = min((utc(doc["query_timestamp"]) for doc in docs), default=now)

    weatherRecords = list(db["current_weather_observations"].find({
        "observation_timestamp": {
            "$gte": (earliest-weatherMaxAge),
            "$lte": now,
        },
        "query_timestamp": {"$lte":now},
    },max_time_ms=20000))

    byID = {segment["segmentID"]: segment for segment in segments}
    latestBySegment = {}
    unresolved = 0



    for doc in docs:
        matches = candidate_matches(doc, segments)
        if not matches["candidateSegmentIDs"]:
            unresolved += 1
            continue

        for candidate in matches["segmentMatchCandidates"]:
            segmentID = candidate["segmentID"]
            previous = latestBySegment.get(segmentID)
            if ((previous is None) or (utc(doc["query_timestamp"]) >utc(previous[0]["query_timestamp"]))):
                latestBySegment[segmentID] = (doc,candidate)

    results = []
    for segmentID, (doc, candidate) in latestBySegment.items():
        speed = doc.get("currentSpeed")
        freeFlow = doc.get("freeFlowSpeed")

        if (isinstance(speed, bool) or isinstance(freeFlow, bool) or not isinstance(speed, (int, float)) or not isinstance(freeFlow, (int, float)) or not math.isfinite(speed) or not math.isfinite(freeFlow) or speed < 0 or freeFlow <= 0):
            continue
        historical = byID[segmentID]
        coordinates = historical["coordinates"]["coordinates"]
        trafficTime = utc(doc["query_timestamp"])

        # Latest fresh weather per station, available when traffic was fetched.
        stations = {}
        for weather in weatherRecords:
            observed = utc(weather["observation_timestamp"])
            retrieved = utc(weather["query_timestamp"])
            if not ((trafficTime-weatherMaxAge <= observed <= trafficTime) and (retrieved <= trafficTime)):
                continue

            stationID = weather["stationID"]
            previous = stations.get(stationID)
            if ((previous is None) or (observed > utc(previous["observation_timestamp"]))):
                stations[stationID] = weather

        nearby = []
        for weather in stations.values():
            meters = distanceMeters(coordinates, weather["coordinates"]["coordinates"])
            if meters <= 50000:
                nearby.append((meters,weather))


        selectedWeather=None
        if nearby:
            meters,weather = min(nearby,key=lambda item: item[0])
            selectedWeather = {
                "stationID": weather["stationID"],
                "stationName": weather.get("stationName"),
                "distanceMeters": round(meters),
                "observation_timestamp": weather["observation_timestamp"],
                "query_timestamp": weather["query_timestamp"],
                **{
                    field: weather.get(field)
                    for field in ("temperature", "windSpeed", "windGust", "visibility", "precipitationLast3Hours", "relHumidity")
                },
            }

        results.append({
            "segmentID": segmentID,
            "roadname": historical.get("roadname"),
            "direction": historical.get("direction"),
            "fromSegment": historical.get("fromSegment"),
            "toSegment": historical.get("toSegment"),
            "coordinates": historical["coordinates"],
            "startCoordinates": historical.get("startCoordinates"),
            "endCoordinates": historical.get("endCoordinates"),
            "vehicleCount": historical.get("vehicleCount"),
            "historicalTimestamp": historical["timestamp"],
            "trafficObservationID": doc["_id"],
            "trafficTimestamp": doc["query_timestamp"],
            "currentSpeedMph": speed,
            "freeFlowSpeedMph": freeFlow,
            "slowdownPercent": (1-speed/freeFlow)*100,
            "association": candidate,
            "matchMethod": matchesMethod(),
            "weather": selectedWeather,
        })

    results.sort(key=lambda row: (-row["slowdownPercent"],row["segmentID"])) # just lambda it don't do it iteratively
    ranked = results[:limit]

    # helper like previously to normalzie timestamps
    def observationRange(timestamps):
        values = [utc(value) for value in timestamps if value is not None]
        if not values: # default check
            return None

        return {"oldest": min(values), "newest": max(values), "count": len(values)}

    return {
        "asOf": now,
        "radiusMeters": radiusMeters,
        "trafficMaxAgeMinutes": None, # prev implementaion 90
        "weatherMaxAgeMinutes": 180,
        "weatherRadiusMeters": 50000,
        "nearbyHistoricalSegments": len(segments),
        "trafficObservationsConsidered": len(docs),
        "unresolvedTrafficObservations": unresolved,
        "totalComparableSegments": len(results),
        #"results": results[:limit],
        "results": ranked, # now normalized
        "primaryObservationRange":observationRange([row["trafficTimestamp"] for row in ranked]),
        "standaloneObservationRange":observationRange([doc["query_timestamp"] for doc in docs]),
        "trafficObservations": docs,
        "disclaimer": ("The road associations are only approximate. Multiple historic segments taken from the hsitorical Chicago dataset may share one TomTom observation. And the historical counts are not current counts!"),
    }


def matchesMethod():
    return "openlr_geometry"