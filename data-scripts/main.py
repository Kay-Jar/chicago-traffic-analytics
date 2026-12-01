import argparse
import hashlib
import json
import os # THIS IS NECESSARY FOR ACCESSING SECRETS ON GCP!
from datetime import datetime, timezone
from pathlib import Path
import functions_framework
import requests # THIS IS ALSO NECESSARY FOR THE API CALLS THEMSELVES!
from bson import json_util
from pymongo import MongoClient



# below is code for getting and uploading to mongodb
# =========================================

DATABASE = "Chicago-Database" # mongodb db name
LOCATIONS_FILE = Path(__file__).with_name("locations.json") # for testing now
STATIONS = {"KORD": "Chicago O'Hare International Airport", "KMDW": "Chicago Midway International Airport"} # the two chicago stations we are focusing: ohare and midway


def documentID(*parts):
    value = "|".join(str(part) for part in parts)
    return hashlib.sha256(value.encode()).hexdigest()


# getting tomtom data
def getTomTom(session, location, queryTime, runID):
    response = session.get("https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json",
        params={ # readability for the params needed
            "key": os.environ["TOMTOM_API_KEY"], # gcp key name to call
            "point": f"{location['latitude']},{location['longitude']}",
            "unit": "MPH", # we are imperial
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
        "requestedLocationName": location["name"],
        "confidence": flow.get("confidence"),
        "frc": flow.get("frc"),
        "sourceType": "live_api",
        "importedAt": queryTime,
    }


# getting weather from the weather API we have
def getWeather(session,stationID,stationName,queryTime):
    response = session.get(f"https://api.weather.gov/stations/{stationID}/observations/latest",
        headers={
            "User-Agent": os.environ["NWS_USER_AGENT"],
            "Accept": "application/geo+json",
        },
        timeout=30,
    )

    response.raise_for_status()
    observation = response.json()
    properties =observation["properties"]

    observationTime = datetime.fromisoformat(properties["timestamp"].replace("Z","+00:00"))
    if observationTime.tzinfo is None: # base case
        raise ValueError("NWS observation timestamp has no timezone!!")

    observationTime = observationTime.astimezone(timezone.utc) # we are going with UTC for now. can convert hopefully in frontend later
    geometry = observation["geometry"]
    if geometry["type"] != "Point": # base case
        raise ValueError("NWS observation has no Point geometry!!")

    # SHould match mongodb collection's schema
    document = {
        "_id": "nws_" + documentID(stationID, observationTime.isoformat()),
        "coordinates": geometry,
        "query_timestamp": queryTime,
        "observation_timestamp": observationTime,
        "stationID": stationID,
        "stationName": stationName,
        "relHumidity": properties.get("relativeHumidity"),
    }
    for field in ("temperature","windSpeed","windGust","visibility","precipitationLast3Hours"):
        document[field] = properties.get(field)

    return document


def collect(write=False, runID=None):
    docs = []
    failures = []
    queryTime = datetime.now(timezone.utc)
    runID = runID or queryTime.isoformat()
    locations = json.loads(LOCATIONS_FILE.read_text())

    with requests.Session() as session:
        for location in locations:
            try:
                doc = getTomTom(session,location,queryTime,runID)
                docs.append(("current_traffic_observations", doc))
            except Exception as error:
                # avoid logging request URLs that contain the api key!!!
                failures.append({"source": location["name"], "error": type(error).__name__})

        for stationID, stationName in STATIONS.items():
            try:
                doc = getWeather(session, stationID, stationName, queryTime)
                docs.append(("current_weather_observations", doc))
            except Exception as error: # honestly, catch all for any errors idc
                failures.append({"source": stationID,"error": type(error).__name__})

    inserted = 0
    if write:
        with MongoClient(os.environ["MONGODB_URI"], serverSelectionTimeoutMS=10000) as client: # connect to monogodb
            database =client[DATABASE]

            for collection,doc in docs:
                result = database[collection].update_one({"_id": doc["_id"]},{"$setOnInsert":doc}, upsert=True)
                inserted+=int(result.upserted_id is not None)
    else:
        for collection, doc in docs:
            print(collection)
            print(json_util.dumps(doc, indent=2))

    summary = {"fetched": len(docs), "inserted": inserted, "write_enabled": write, "failures": failures}
    print(json.dumps(summary))
    return summary



# ===================================================
# code for the GCP cloud function

@functions_framework.http
def collectObservations(request):
    try:
        summary = collect(write=True,runID=request.headers.get("X-CloudScheduler-ScheduleTime"))
        status = 500 if summary["failures"] else 200 # quick one liner to check if succesfull call: note to self: 200 for succesfull 500 for error
        return summary,status
    
    except Exception as error: # catch all for any errors
        print(json.dumps({"error": type(error).__name__}))
        return {"error": "Collection failed$ Check execution logs!!"}, 500


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    result = collect(write=args.write)
    raise SystemExit(1 if result["failures"] else 0)