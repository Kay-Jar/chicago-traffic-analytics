from datetime import datetime, timezone
from database_connection import historic_traffic_observations


def parseDate(value):
    if not isinstance(value, str):
        raise ValueError("Dates must use YYYY-MM-DD!")

    try:
        return datetime.strptime(value,"%Y-%m-%d").replace(tzinfo=timezone.utc)
    except ValueError:
        raise ValueError("Dates must use YYYY-MM-DD!") from None


def directionalTrafficComparison(roadName,startDate,endDate):
    startDate,endDate = parseDate(startDate),parseDate(endDate)

    if startDate >= endDate:
        raise ValueError("Start date must precede its end date!")

    if not isinstance(roadName, str) or not roadName.strip():
        raise ValueError("A road name is required!")

    roadName = roadName.strip().upper()

    pipeline = [
        {
            "$match": {
                "roadname": roadName,
                "timestamp": {"$gte":startDate,"$lt":endDate},
                "direction": {"$in": ["NB","SB","EB","WB"]},
                "segmentID": {"$type":"number"},
                "vehicleCount": {"$type":"number", "$gte":0},
            }
        },
        {
            "$group": {
                "_id": {
                    "segmentID": "$segmentID",
                    "direction": "$direction"
                },
                "averageVolume": {"$avg": "$vehicleCount"},
                "recordCount": {"$sum": 1},
                "fromSegment": {"$first": "$fromSegment"},
                "toSegment": {"$first": "$toSegment"},
                "coordinates": {"$first": "$coordinates"},
                "startCoordinates": {"$first":"$startCoordinates"},
                "endCoordinates": {"$first":"$endCoordinates"},
            }
        },
        {
            "$facet": {
                "directionalAverages": [
                    {
                        "$group": {
                            "_id": "$_id.direction",
                            "averageVolume": {"$avg":"$averageVolume"},
                            "segmentCount": {"$sum":1},
                            "recordCount": {"$sum":"$recordCount"},
                        }
                    },
                    {
                        "$project": {
                            "_id": 0,
                            "direction": "$_id",
                            "averageVolume":1,
                            "segmentCount":1,
                            "recordCount":1,
                        }
                    },
                    {"$sort": {"direction": 1}},
                ],
                "segmentAverages": [
                    {
                        "$project": {
                            "_id": 0,
                            "segmentID":"$_id.segmentID",
                            "direction":"$_id.direction",
                            "averageVolume": 1,
                            "recordCount": 1,
                            "fromSegment": 1,
                            "toSegment": 1,
                            "coordinates": 1,
                            "startCoordinates": 1,
                            "endCoordinates": 1,
                        }
                    },
                    {"$sort": {"direction": 1,"segmentID": 1}},
                ],
            }
        },
    ]

    facet = next(historic_traffic_observations.aggregate(pipeline, maxTimeMS=20000), {})
    results = facet.get("directionalAverages", [])
    segmentAverages = facet.get("segmentAverages", [])

    averages = {}
    for result in results:
        averages[result["direction"]] = result["averageVolume"]

    if "NB" in averages and "SB" in averages:
        direction1,direction2 = "NB","SB"
    elif "EB" in averages and "WB" in averages:
        direction1,direction2 = "EB","WB"
    else:
        return {
            "roadname": roadName,
            "period": {"start": startDate, "endExclusive": endDate},
            "metric": "Reported average daily traffic volume",
            "directionalAverages": results,
            "segmentAverages": segmentAverages,
            "comparison": None,
            "message": "Insufficient directional data",
        }

    average1 = averages[direction1]
    average2 = averages[direction2]

    mean = (average1 + average2) / 2
    percentageDifference = 0

    if mean > 0:
        percentageDifference = (abs(average1-average2)/mean)*100

    busierDirection = None

    if average1 > average2:
        busierDirection = direction1
    elif average2 > average1:
        busierDirection = direction2

    return {
        "roadname": roadName,
        "period": {"start": startDate, "endExclusive": endDate},
        "metric": "Reported average daily traffic volume",
        "directionalAverages": results,
        "segmentAverages": segmentAverages,
        "comparison": {
            "directions": [direction1,direction2],
            "percentageDifference": round(percentageDifference,2),
            "busierDirection": busierDirection,
        },
        "message": "Comparison successful",
    }
