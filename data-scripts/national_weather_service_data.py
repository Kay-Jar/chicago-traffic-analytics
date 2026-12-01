import os
from datetime import datetime, timezone
from document_id import documentID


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