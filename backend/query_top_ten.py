from datetime import datetime, timedelta, timezone
from database_connection import current_traffic_observations, historic_traffic_observations, current_weather_observations

# Query 3 top ten busiest road segments
def busyRoadSegments(userLongitude, userLatitude, radiusMiles, startDate, endDate):
    pipeline = [
        {
            "$match": {
                "coordinates": {
                    "$geoWithin": {
                        "$centerSphere": [
                            [userLongitude, userLatitude],
                            radiusMiles / 3958.8
                        ]
                    }
                },
                "timestamp": { "$gte": startDate, "$lt": endDate },
                "segmentID": {"$type": "number"},
                "vehicleCount": {"$type": "number", "$gte": 0},
            }
        },
        {
            "$group": {
                "_id": "$segmentID",
                "roadname": {"$first": "$roadname"},
                "averageVolume": {"$avg": "$vehicleCount"}
            }
        },
        {
            "$sort": {"averageVolume": -1, "_id": 1 }
        },
        {
            "$limit": 10
        },
        {
            "$project": {
                "_id": 0,
                "segmentID": "$_id",
                "roadname": 1,
                "averageVolume": 1
            }
        }
    ]
    return list(historic_traffic_observations.aggregate(pipeline, maxTimeMS = 20000)) # need to bound prior to deploying in case something hangs