from datetime import datetime, timedelta, timezone
from database_connection import current_traffic_observations, historic_traffic_observations, current_weather_observations

# lookup returns the nearest observation within 500 meters collected in the last 30 minutes
def findRecentTraffic(latitude,longitude,maxAgeMinutes=30,maxDistanceMeters=500):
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

