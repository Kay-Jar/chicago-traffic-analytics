import os
from document_id import documentID

# getting tomtom data
def getTomTom(session, location, queryTime, runID):
    response = session.get("https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json",
        params={ # readability for the params needed
            "key": os.environ["TOMTOM_API_KEY"], # gcp key name to call
            "point": f"{location['latitude']},{location['longitude']}",
            "unit": "MPH", # we are imperial
            "openLr": "true", # to get the direction of road segments using BEARINGS believe it or not
        }, 
        timeout=30)
    response.raise_for_status()
    flow = response.json()["flowSegmentData"]

    # ngl this one liner might caus ea lot of debugging headaches
    geometry = [[point["longitude"],point["latitude"]] for point in flow["coordinates"]["coordinate"]] # one liner hoping this will make life easier

    # default case for insufficient geometry
    if len(geometry) <2:
        raise ValueError("TomTom returned insufficient road geometry!!")

    # SHOULD REFLECT WHAT IS IN MONGODB's SCHEMA!!
    return {
        "_id": "tomtom_" + documentID(location["latitude"], location["longitude"], runID),
        "coordinates": {
            "type": "Point",
            "coordinates": [location["longitude"],location["latitude"],],
        },
        "query_timestamp": queryTime,
        "currentSpeed": flow["currentSpeed"],
        "freeFlowSpeed": flow["freeFlowSpeed"],
        "currentTravelTime": flow["currentTravelTime"],
        "freeFlowTravelTime": flow["freeFlowTravelTime"],
        "roadClosure": flow["roadClosure"],
        "roadGeometry": {
            "type": "LineString",
            "coordinates": geometry,
        },
        "segmentID": None,
        "matchStatus": "pending",
        "openlr": flow.get("openlr"),
        "requestedLocationName": location["name"],
        "confidence": flow.get("confidence"),
        "frc": flow.get("frc"),
        "sourceType": "live_api",
        "importedAt": queryTime,
    }