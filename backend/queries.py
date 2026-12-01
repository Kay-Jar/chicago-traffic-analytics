from datetime import datetime, timedelta, timezone
from database_connection import current_traffic_observations

def findRecentTraffic(latitude,longitude,maxAgeMinutes=15,maxDistanceMeters=500):
    cutoff = (datetime.now(timezone.utc)-timedelta(minutes=maxAgeMinutes))

    return current_traffic_observations.find_one({
        "coordinates": {
            "$near": {
                "$geometry": {
                    "type": "Point",
                    "coordinates": [longitude,latitude],
                },
                "$maxDistance": maxDistanceMeters,
            }
        },
        "query_timestamp": {"$gte":cutoff},
    })