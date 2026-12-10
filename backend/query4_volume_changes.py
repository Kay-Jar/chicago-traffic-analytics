from datetime import datetime, timezone
from database_connection import historic_traffic_observations


def parseDate(value):
    if not isinstance(value, str): # base check
        raise ValueError("Dates must use YYYY-MM-DD!")

    try:
        return datetime.strptime(value,"%Y-%m-%d").replace(tzinfo=timezone.utc)
    except ValueError:
        raise ValueError("Dates must use YYYY-MM-DD!") from None



def trafficVolumeChanges(start1,end1,start2,end2,limit=10):
    start1,end1 = parseDate(start1),parseDate(end1)
    start2,end2 = parseDate(start2),parseDate(end2)

    if (start1 >= end1) or (start2 >= end2): # default check to see if dates are chronological proper
        raise ValueError("Each start date must precede its end date!") 


    if isinstance(limit, bool) or not isinstance(limit, int): # default check fro accepting integers
        raise ValueError("Limit must be an integer!")


    if not (1<= limit <=100):
        raise ValueError("Limit must be between 1 and 100!")


    # so separate conditions also handle any overlapping date ranges correctly
    # wrriten up in write up
    inPeriod1 = {
        "$and": [
            {"$gte": ["$timestamp", start1]}, {"$lt": ["$timestamp", end1]},
        ]
    }
    inPeriod2 = {
        "$and": [
            {"$gte": ["$timestamp", start2]}, {"$lt": ["$timestamp", end2]},
        ]
    }

    pipeline = [
        {
            "$match": {
                "$or": [
                    {"timestamp": {"$gte": start1, "$lt": end1}}, {"timestamp": {"$gte": start2, "$lt": end2}},
                ],
                "segmentID": {"$type": "number"},
                "vehicleCount": {"$type": "number", "$gte": 0},
            }
        },
        {
            "$group": {
                "_id": "$segmentID",
                "roadname": {"$first": "$roadname"},
                "direction": {"$first": "$direction"},
                "fromSegment": {"$first": "$fromSegment"},
                "toSegment": {"$first": "$toSegment"},
                "coordinates": {"$first": "$coordinates"},
                "startCoordinates": {"$first":"$startCoordinates"},
                "endCoordinates": {"$first":"$endCoordinates"},
                "average1": {
                    "$avg": {"$cond": [inPeriod1, "$vehicleCount", None]}
                },
                "average2": {
                    "$avg": {"$cond": [inPeriod2, "$vehicleCount", None]}
                },
                "records1": {
                    "$sum": {"$cond": [inPeriod1, 1, 0]}
                },
                "records2": {
                    "$sum": {"$cond": [inPeriod2, 1, 0]}
                },
            }
        },
        {
            "$match": {
                "records1": {"$gt": 0},
                "records2": {"$gt": 0},
                "average1": {"$gt": 0},
            }
        },
        {
            "$set": {
                "percentageChange": {
                    "$multiply": [
                        {
                            "$divide": [
                                {"$subtract": ["$average2", "$average1"]}, "$average1",
                            ]
                        },
                        100,
                    ]
                }
            }
        },
        {
            "$project": {
                "_id": 0,
                "segmentID": "$_id",
                "roadname": 1,
                "direction": 1,
                "fromSegment": 1,
                "toSegment": 1,
                "coordinates": 1,
                "startCoordinates": 1,
                "endCoordinates": 1,
                "average1": 1,
                "average2": 1,
                "records1": 1,
                "records2": 1,
                "percentageChange": 1,
            }
        },
        {
            "$facet": {
                "largestIncreases": [
                    {"$match": {"percentageChange": {"$gt": 0}}},
                    {"$sort": {"percentageChange": -1, "segmentID": 1}},
                    {"$limit": limit},
                ],
                "largestDecreases": [
                    {"$match": {"percentageChange": {"$lt": 0}}},
                    {"$sort": {"percentageChange": 1, "segmentID": 1}},
                    {"$limit": limit},
                ],
                "comparisonSummary": [
                    {"$count": "comparableSegments"}
                ],
            }
        },
    ]


    result = next(historic_traffic_observations.aggregate(pipeline,maxTimeMS=20000), {})
    summary = result.get("comparisonSummary", [])

    return { # end of query so return all the necessary
        "period1": {"start": start1, "endExclusive": end1},
        "period2": {"start": start2, "endExclusive": end2},
        "metric": "Reported average daily traffic volume",
        "comparableSegments": (summary[0]["comparableSegments"] if summary else 0),
        "largestIncreases": result.get("largestIncreases", []),
        "largestDecreases": result.get("largestDecreases", []),
    }