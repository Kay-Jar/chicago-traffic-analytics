import argparse
import json
import os # THIS IS NECESSARY FOR ACCESSING SECRETS ON GCP!
from datetime import datetime, timezone
from pathlib import Path
import functions_framework
import requests # THIS IS ALSO NECESSARY FOR THE API CALLS THEMSELVES!
from bson import json_util
from pymongo import MongoClient

# our helper getters
from national_weather_service_data import getWeather
from tomtom_data import getTomTom



# below is code for getting and uploading to mongodb
# =========================================

DATABASE = "Chicago-Database" # mongodb db name
LOCATIONS_FILE = Path(__file__).with_name("locations.json") # for testing now
STATIONS = {"KORD": "Chicago O'Hare International Airport", "KMDW": "Chicago Midway International Airport"} # the two chicago stations we are focusing: ohare and midway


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