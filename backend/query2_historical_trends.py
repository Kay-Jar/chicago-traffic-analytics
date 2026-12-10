from datetime import datetime, timezone
from database_connection import historic_traffic_observations


def parseDate(value):
    if not isinstance(value, str): # default check to make sure dates are using proper format
        raise ValueError("Dates must use YYYY-MM-DD!")
    try:
        parsed = datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        raise ValueError("Dates must use YYYY-MM-DD!") from None

    if (parsed.strftime("%Y-%m-%d") != value):
        raise ValueError("Dates must use YYYY-MM-DD!")


    return parsed.replace(tzinfo=timezone.utc)


def historicalTrafficTrends(segmentID,startDate,endDate):
    if isinstance(segmentID, bool) or not isinstance(segmentID, int):
        raise ValueError("segmentID must be an integer!")

    
    start = parseDate(startDate)
    end = parseDate(endDate)

    if (start >= end):
        raise ValueError("Start date must precede its end date!")

    pipeline = [
        {
            "$match": {
                "segmentID": segmentID,
                "timestamp": {"$gte":start,"$lt":end},
                "vehicleCount": {"$type":"number", "$gte":0},
            }
        },
        {
            "$facet": {
                "monthlyTrends": [
                    {
                        "$group": {
                            "_id": {
                                "year": {"$year": {"date": "$timestamp", "timezone": "UTC"}},
                                "month": {"$month": {"date":"$timestamp", "timezone": "UTC"}},
                            },
                            "averageVolume": {"$avg": "$vehicleCount"},
                            "minimumVolume": {"$min":"$vehicleCount"},
                            "maximumVolume": {"$max":"$vehicleCount"},
                            "recordCount": {"$sum":1},
                            "firstRecordDate": {"$min": "$timestamp"},
                            "lastRecordDate": {"$max":"$timestamp"},
                            "observedDates": {"$addToSet":"$timestamp"},
                        }
                    },
                    {
                        "$project": {
                            "_id": 0,
                            "year": "$_id.year",
                            "month": "$_id.month",
                            "averageVolume": 1,
                            "minimumVolume": 1,
                            "maximumVolume": 1,
                            "recordCount": 1,
                            "observedDays": {"$size":"$observedDates"},
                            "firstRecordDate": 1,
                            "lastRecordDate": 1,
                        }
                    },
                    {"$sort": {"year":1,"month":1}},
                ],
                "segment": [
                    {"$sort": {"timestamp": -1}}, {"$limit": 1},
                    {
                        "$project": {
                            "_id": 0,
                            "segmentID": 1,
                            "roadname": 1,
                            "direction": 1,
                            "fromSegment": 1,
                            "toSegment": 1,
                            "coordinates": 1,
                            "startCoordinates": 1,
                            "endCoordinates": 1,
                        }
                    },
                ],
            }
        },
    ]

    facet = next(historic_traffic_observations.aggregate(pipeline, maxTimeMS=20000), {})
    monthlyTrends = facet.get("monthlyTrends", [])
    segmentDocs = facet.get("segment", [])
    segment = segmentDocs[0] if segmentDocs else None

    return {
        "segmentID": segmentID,
        "segment": segment,
        "period": {"start": start, "endExclusive": end},
        "metric": "Reported average daily traffic volume",
        "monthlyTrends": monthlyTrends,
        "message": ("Trends retrieved" if monthlyTrends else "No data for this segment and date range!"),
        "disclaimer": ("Stats summarize the source's reported rolling 30day avg daily traffic counts AND NOT raw daily counts!! Months may contain only partial data BEWARE!! Missing dates are not treated as zero if you are reading this"), # front end disclaimer!!
    }