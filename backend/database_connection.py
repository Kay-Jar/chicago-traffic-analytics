import os
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv()

MONGODB_URI = os.getenv("MONGODB_URI")

if not MONGODB_URI:
    raise ValueError("MONGODB_URI is not set")

# Connect to MongoDB Atlas
client = MongoClient(MONGODB_URI)

# database
db = client["Chicago-Database"]

# collections
current_traffic_observations = db["current_traffic_observations"]
historic_traffic_observations = db["historic_traffic_observations"]
current_weather_observations = db["current_weather_observations"]