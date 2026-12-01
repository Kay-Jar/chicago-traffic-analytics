from database_connection import current_traffic_observations # current_traffic_observations is the mongodb collection name

def createIndexes():
    current_traffic_observations.create_index([("coordinates","2dsphere")])
    current_traffic_observations.create_index("query_timestamp")



if __name__ == "__main__":
    createIndexes()
    print("Traffic indexes created!")