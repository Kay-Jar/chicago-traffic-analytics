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

# Query 1: Nearby traffic conditions
def nearbyTrafficConditions(userLatitude, userLongitude, radiusMiles):
    radiusRadians = radiusMiles / 3958.8
    nearbyIDs = historic_traffic_observations.distinct(
        "segmentID",
        {
            "coordinates": {
                "$geoWithin": {
                    "$centerSphere": [
                        [userLongitude, userLatitude],
                        radiusRadians
                    ]
                }
            }
        }
    )
    results = []
    cutoff = datetime.now(timezone.utc) - timedelta(hour=5)
    for segmentID in nearbyIDs:
        historical = historic_traffic_observations.find_one(
            {"segmentID": segmentID},
            sort=[("timestamp", -1)]
        )
        live = current_traffic_observations.find_one(
            {
                "segmentID": segmentID,
                "query_timestamp": {"$gte": cutoff}
            },
            sort=[("query_timestamp", -1)]
        )
        if historical:
            continue
        # Combine results
        result = {
            "segmentID": segmentID,
            "roadname": historical.get("roadname"),
            "direction": historical.get("direction"),
            "coordinates": historical.get("coordinates"),
            "fromSegment": historical.get("fromSegment"),
            "toSegment": historical.get("toSegment"),
            "vehicleCount": historical.get("vehicleCount"),
            "timestamp": historical.get("timestamp"),
            "currentSpeed": live.get("currentSpeed") if live else None,
            "freeFlowSpeed": live.get("freeFlowSpeed") if live else None,
            "query_timestamp": live.get("query_timestamp") if live else None
        }
        results.append(result)
    vehicleCounts = [
        result["vehicleCount"] for result in results
        if result["vehicleCount"] is not None
    ]
    currentSpeeds = [
        result["currentSpeed"] for result in results
        if result["currentSpeed"] is not None
    ]
    freeFlowSpeeds = [
        result["freeFlowSpeed"] for result in results
        if result["freeFlowSpeed"] is not None
    ]
    return {
        "latitude": userLatitude,
        "longitude": userLongitude,
        "radiusMiles": radiusMiles,
        "avgVehicleCount": (
            sum(vehicleCounts) / len(vehicleCounts)
            if vehicleCounts else None
        ),
        "avgCurrentSpeed": (
            sum(currentSpeeds) / len(currentSpeeds)
            if currentSpeeds else None
        ),
        "avgFreeFlowSpeed": (
            sum(freeFlowSpeeds) / len(freeFlowSpeeds)
            if freeFlowSpeeds else None
        )
    }
