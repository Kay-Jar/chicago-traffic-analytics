import os
import requests
import json
from datetime import datetime, timedelta


API_URL = (
    "https://data.cityofchicago.org/api/v3/views/gc7y-n4xa/query.json"
)

APP_TOKEN = os.environ["CITY_APP_TOKEN"] # updating to use the GCP stored token for security + ease of access

if not APP_TOKEN:
    raise ValueError(
        "Please set the CITY_APP_TOKEN environment variable."
    )

headers = {
    "X-App-Token": APP_TOKEN,
    "Accept": "application/json"
}

# Collect data from the first day of each month
data = []

for year in range(2020, 2026):
    for month in range(1, 13):

        start = datetime(year, month, 1)
        end = start + timedelta(days=1)

        start_date = start.isoformat()
        end_date = end.isoformat()

        query = f"""
            SELECT *
            WHERE timestamp >= '{start_date}'
            AND timestamp < '{end_date}'
            ORDER BY timestamp, :id
        """

        page_number = 1
        page_size = 10000

        while True:
            response = requests.post(
                API_URL,
                headers=headers,
                json={
                    "query": query,
                    "page": {
                        "pageNumber": page_number,
                        "pageSize": page_size
                    }
                },
                timeout=120
            )

            response.raise_for_status()

            rows = response.json()

            if not rows:
                break

            data.extend(rows)

            print(
                f"Downloaded {start_date}, "
                f"page {page_number}: {len(rows)} records"
            )

            if len(rows) < page_size:
                break

            page_number += 1

print(f"Total records downloaded: {len(data)}")

traffic_documents = []

# Convert API records into MongoDB document format
for row in data:

    # Convert coordinates to GeoJSON Point format
    coordinates = {
        "type": "Point",
        "coordinates": [
            float(row["midpointlon"]),
            float(row["midpointlat"])
        ]
    }

    start_coordinates = {
        "type": "Point",
        "coordinates": [
            float(row["startlon"]),
            float(row["startlat"])
        ]
    }

    end_coordinates = {
        "type": "Point",
        "coordinates": [
            float(row["endlon"]),
            float(row["endlat"])
        ]
    }

    document = {
        "timestamp": row.get("timestamp"),
        "coordinates": coordinates,
        "roadname": row.get("roadname"),
        "vehicleCount": (
            int(row["vehiclecount"])
            if row.get("vehiclecount") not in (None, "")
            else None
        ),
        "id": row.get(":id"),
        "segmentID": row.get("segmentid"),
        "direction": row.get("direction"),
        "fromSegment": row.get("fromsegment"),
        "toSegment": row.get("tosegment"),
        "startCoordinates": start_coordinates,
        "endCoordinates": end_coordinates
    }

    traffic_documents.append(document)

# Locate the data-scripts directory
base_dir = os.path.dirname(os.path.abspath(__file__))

# Create the data directory if it does not exist
data_dir = os.path.join(base_dir, "data")
os.makedirs(data_dir, exist_ok=True)

# Save as JSON file
output_path = os.path.join(data_dir, "traffic_data.json")

with open(output_path, "w", encoding="utf-8") as file:
    json.dump(
        traffic_documents,
        file,
        indent=2,
        ensure_ascii=False
    )

print(
    f"Saved {len(traffic_documents)} "
    f"traffic documents to {output_path}"
)