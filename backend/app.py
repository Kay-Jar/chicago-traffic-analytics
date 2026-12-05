# for my reference: https://docs.tomtom.com/search-api/documentation/search-service/category-search
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote
from uuid import uuid4
import requests
from bson import json_util
from flask import Flask, Response, request
from pymongo.errors import PyMongoError
from database_connection import current_traffic_observations, historic_traffic_observations, current_weather_observations
from queries import findRecentTraffic
from query_nearby_traffic import nearbyTrafficConditions
from query_top_ten import busyRoadSegments
from query4_volume_changes import trafficVolumeChanges # query 4 for volume changes
from query5_directional_comparison import directionalTrafficComparison
from query6_weather_conditions import trafficWeatherConditions # query 6 for weather conditions
from query2_historical_trends import historicalTrafficTrends # query 2
import math

# reusing my collector from data-scripts/
scriptsDirectory = Path(__file__).resolve().parents[1]/"data-scripts"
sys.path.insert(0, str(scriptsDirectory))
from tomtom_data import getTomTom # this HAS to be here otherwise the startup fails


app = Flask(__name__)


def jsonResponse(data, status=200):
    return Response(json_util.dumps(data), status=status, mimetype="application/json")


def geocodeAddress(session, address):
    response = session.get(
        f"https://api.tomtom.com/search/2/geocode/"
        f"{quote(address, safe='')}.json",
        params={
            "key": os.environ["TOMTOM_API_KEY"], # here's the TOMTOM_API_KEY pulled from gcp
            "countrySet": "US",
            "lat": 41.8781,
            "lon": -87.6298,
            "limit": 1,
        },
        timeout=30,
    )
    response.raise_for_status()

    results = response.json().get("results", [])
    if not results: # base case
        return None

    result = results[0]
    return {"latitude": result["position"]["lat"],"longitude": result["position"]["lon"],"resolvedAddress": result.get("address", {}).get("freeformAddress", address)}



@app.post("/api/traffic")
def trafficByAddress():
    location = None
    body = request.get_json(silent=True)
    if not isinstance(body, dict): # base case
        return jsonResponse({"ERROR": "Send a JSON object!"}, 400)
    
    if "latitude" in body or "longitude" in body:
        latitude = body.get("latitude")
        longitude = body.get("longitude")

        for val in (latitude, longitude):
            if (isinstance(val, bool) or not isinstance(val, (int, float)) or not math.isfinite(val)):
                return jsonResponse({"ERROR": "Latitude and longitude must be finite numbers!"}, 400)

        location = {"latitude": latitude,"longitude": longitude}

    else:
        address = body.get("address")
        if not isinstance(address, str) or not address.strip():
            return jsonResponse({"ERROR": "Provide an address or latitude and longitude!"},400)

        address = address.strip()
        if (len(address) > 300):
            return jsonResponse({"ERROR": "The address is too long!"},400)
        
    # crashes when deploying/running query
    #address = address.strip()
    #if len(address) > 300: # base case
        #return jsonResponse({"ERROR": "The address is too long!"}, 400)

    try:
        with requests.Session() as session:
            if location is None: # default check
                location = geocodeAddress(session,address)
                if location is None:
                    return jsonResponse({"ERROR": "Address not found!"}, 404)
            latitude = location["latitude"]
            longitude = location["longitude"]

            # Approximate Chicago-area bounds, including nearby outskirts.
            # These are not exact city boundaries.
            if not ((41.60 <= latitude <= 42.10) and (-88.00 <= longitude <= -87.50)):
                return jsonResponse({"ERROR": "Location is outside of Chicago bounds!"},400)

            observation = findRecentTraffic(latitude, longitude)
            cached = observation is not None

            if observation is None:
                queryTime = datetime.now(timezone.utc)
                observation = getTomTom(session,
                    {
                        "name": "On-demand location",
                        "latitude": latitude,
                        "longitude": longitude,
                    },
                    queryTime, str(uuid4()))
                
                observation["collectionTrigger"] = "user_search"
                current_traffic_observations.update_one({"_id": observation["_id"]},{"$setOnInsert": observation},upsert=True)

            return jsonResponse({"cached": cached,"location": location,"observation": observation})

    except requests.RequestException as error:
        # we want to avoid logging request URLs containing the API key or address!!
        app.logger.error("External API failure: %s",type(error).__name__)
        return jsonResponse({"ERROR": "Traffic provider unavailable!"},502) # 502 is our unique api failure

    except PyMongoError as error:
        app.logger.error("Database failure: %s",type(error).__name__)
        return jsonResponse({"ERROR": "Database unavailable!"}, 503) # 503 is our unique db failure with mongodb

    except Exception as error:
        app.logger.error("Traffic lookup failure: %s",type(error).__name__)
        return jsonResponse({"ERROR": "Traffic lookup failed!"}, 500)

# Query for top 10 busy areas GET request
@app.get("/api/traffic-nearby")
def trafficNearby():
    try:
        latitude = float(request.args.get("latitude"))
        longitude = float(request.args.get("longitude"))
        radiusMiles = float(request.args.get("radiusMiles", 5))

        # validate Chicago-area bounds
        if not ((41.60 <= latitude <= 42.10) and
                (-88.00 <= longitude <= -87.50)):
            return jsonResponse({"ERROR": "Location is outside of Chicago bounds!"}, 400)

        if not (0 < radiusMiles <= 50):
            return jsonResponse({"ERROR": "Invalid radius!"}, 400)

        results = nearbyTrafficConditions(
            latitude,
            longitude,
            radiusMiles
        )

        return jsonResponse(results)

    except (TypeError, ValueError):
        return jsonResponse({"ERROR": "Invalid query parameters!"}, 400)

    except requests.RequestException as error:
        # we want to avoid logging request URLs containing the API key or address!!
        app.logger.error("External API failure: %s",type(error).__name__)
        return jsonResponse({"ERROR": "Traffic provider unavailable!"},502)

    except PyMongoError as error:
        app.logger.error("Database failure: %s", type(error).__name__)
        return jsonResponse({"ERROR": "Database unavailable!"}, 503)

    except Exception as error:
        app.logger.error("Traffic lookup failure: %s", type(error).__name__)
        return jsonResponse({"ERROR": "Traffic lookup failed!"}, 500)


# Query for top 10 busy areas GET request
@app.get("/api/traffic-busy-segments")
def trafficBusySegments():
    try:
        latitude = float(request.args.get("latitude"))
        longitude = float(request.args.get("longitude"))
        radiusMiles = float(request.args.get("radiusMiles", 5))
        startDate = request.args.get("startDate")
        endDate = request.args.get("endDate")

        # validate Chicago-area bounds
        if not ((41.60 <= latitude <= 42.10) and
                (-88.00 <= longitude <= -87.50)):
            return jsonResponse({"ERROR": "Location is outside of Chicago bounds!"}, 400)

        if not (0 < radiusMiles <= 50):
            return jsonResponse({"ERROR": "Invalid radius!"}, 400)

        if not startDate or not endDate:
            return jsonResponse({"ERROR": "Start and end dates are required!"}, 400)

        startDate = datetime.strptime(startDate,"%Y-%m-%d").replace(tzinfo=timezone.utc)
        endDate = datetime.strptime(endDate,"%Y-%m-%d").replace(tzinfo=timezone.utc)

        if startDate >= endDate:
            return jsonResponse({"ERROR": "Invalid date range!"}, 400)

        results = busyRoadSegments(
            longitude,
            latitude,
            radiusMiles,
            startDate,
            endDate
        )

        return jsonResponse(results)

    except (TypeError, ValueError):
        return jsonResponse({"ERROR": "Invalid query parameters!"}, 400)

    except requests.RequestException as error:
        # we want to avoid logging request URLs containing the API key or address!!
        app.logger.error("External API failure: %s",type(error).__name__)
        return jsonResponse({"ERROR": "Traffic provider unavailable!"},502)

    except PyMongoError as error:
        app.logger.error("Database failure: %s", type(error).__name__)
        return jsonResponse({"ERROR": "Database unavailable!"}, 503)

    except Exception as error:
        app.logger.error("Traffic lookup failure: %s", type(error).__name__)
        return jsonResponse({"ERROR": "Traffic lookup failed!"}, 500)

#QUERY 2 call
@app.get("/api/traffic/historical-trends")
def historicalTrends():
    try:
        parameters = {name: request.args.get(name) for name in ("segmentID", "startDate", "endDate")}

        if not all(parameters.values()):
            return jsonResponse({"ERROR": "MUST provide segmentID, startDate, and endDate!"},400)

        result = historicalTrafficTrends(segmentID=int(parameters["segmentID"]), startDate=parameters["startDate"], endDate=parameters["endDate"])
        return jsonResponse(result)

    except ValueError as error: # return error to longs especially if something got messed up with the json
        return jsonResponse({"ERROR": str(error)},400)

    except PyMongoError as error:
        app.logger.error("Historical trends query failed: %s",type(error).__name__)
        return jsonResponse({"ERROR": "Database query failed!"},503) # pymong error





# QEURY 4 call
@app.get("/api/traffic/volume-changes")
def volumeChanges():
    try:
        parameters = {name: request.args.get(name) for name in ("start1","end1","start2","end2")} 

        if not all(parameters.values()): # check if proper passed args
            return jsonResponse({"ERROR": "You NEED to provide start1, end1, start2, and end2!"}, 400)

        result = trafficVolumeChanges(**parameters, limit=int(request.args.get("limit","10"))) # call query
        return jsonResponse(result)

    except ValueError as error:
        return jsonResponse({"ERROR": str(error)}, 400)

    except PyMongoError as error: # mongodb errors
        app.logger.error("Volume comparison failed: %s", type(error).__name__)
        return jsonResponse({"ERROR": "Database query failed!"}, 503) # 503 error here in case you are ctrl+fing when setting up GCP    


# QUERY 5 call
@app.get("/api/traffic/directional-comparison")
def directionalComparison():
    try:
        parameters = {name: request.args.get(name) for name in ("roadName","startDate","endDate")}

        if not all(parameters.values()):
            return jsonResponse({"ERROR": "You NEED to provide roadName, startDate, and endDate!"}, 400)

        result = directionalTrafficComparison(**parameters)
        return jsonResponse(result)

    except ValueError as error:
        return jsonResponse({"ERROR": str(error)}, 400)

    except PyMongoError as error:
        app.logger.error("Directional comparison failed: %s", type(error).__name__)
        return jsonResponse({"ERROR": "Database query failed!"}, 503)


# QUERY 6 call
@app.get("/api/traffic/weather-conditions")
def weatherConditions():
    try:
        lat = request.args.get("latitude")
        long = request.args.get("longitude")
        if lat is None or long is None: # default check
            return jsonResponse({"ERROR": "PROVIDE the latitude and longitude!"},400)

        result = trafficWeatherConditions(latitude=float(lat), longitude=float(long), radiusMeters=float(request.args.get("radiusMeters", "5000")), limit=int(request.args.get("limit", "10")))
        return jsonResponse(result)

    except ValueError as error: # something went wrong. Just throw the error out for the logs not my problem until later if the math is all messed up
        return jsonResponse({"ERROR": str(error)},400)

    except PyMongoError as error:
        app.logger.error("The weather conditions query failed: %s",type(error).__name__)
        return jsonResponse({"ERROR": "Database query failed."},503) # 503 for a failed query



if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000)
