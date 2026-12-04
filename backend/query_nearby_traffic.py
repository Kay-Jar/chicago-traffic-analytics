from datetime import datetime, timedelta, timezone
from database_connection import current_traffic_observations, historic_traffic_observations, current_weather_observations

# Query 1: Nearby traffic conditions
def nearbyTrafficConditions(userLatitude, userLongitude, radiusMiles):
    radiusRadians = radiusMiles / 3958.8
    cutoff = datetime.now(timezone.utc) - timedelta(hours=5)
    pipeline = [
        {
            "$match": {
                "coordinates": {
                    "$geoWithin": {
                        "$centerSphere": [
                            [userLongitude, userLatitude],
                            radiusRadians
                        ]
                    }
                }
            }
        },
        {
            "$sort": {"timestamp": -1}
        },
        {
            "$group": {
                "_id": "$segmentID",
                "vehicleCount": {"$first": "$vehicleCount"}
            }
        },
        {
            "$lookup": {
                "from": current_traffic_observations.name,
                "localField": "_id",
                "foreignField": "segmentID",
                "pipeline": [
                    {
                        "$match": {
                            "query_timestamp": {"$gte": cutoff}
                        }
                    },
                    {
                        "$sort": {"query_timestamp": -1}
                    },
                    {
                        "$limit": 1
                    }
                ],
                "as": "live"
            }
        },
        {
            "$unwind": {
                "path": "$live",
                "preserveNullAndEmptyArrays": True
            }
        },
        {
            "$group": {
                "_id": None,
                "avgVehicleCount": {"$avg": "$vehicleCount"},
                "avgCurrentSpeed": {"$avg": "$live.currentSpeed"},
                "avgFreeFlowSpeed": {"$avg": "$live.freeFlowSpeed"}
            }
        },
        {
            "$project": {
                "_id": 0,
                "latitude": {"$literal": userLatitude},
                "longitude": {"$literal": userLongitude},
                "radiusMiles": {"$literal": radiusMiles},
                "avgVehicleCount": 1,
                "avgCurrentSpeed": 1,
                "avgFreeFlowSpeed": 1
            }
        }
    ]
    results = list(historic_traffic_observations.aggregate(pipeline))
    return results[0] if results else {
        "latitude": userLatitude,
        "longitude": userLongitude,
        "radiusMiles": radiusMiles,
        "avgVehicleCount": None,
        "avgCurrentSpeed": None,
        "avgFreeFlowSpeed": None
    }
