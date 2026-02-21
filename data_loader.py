import os
import time

import pandas as pd
import pyarrow.parquet as pq
from neo4j import GraphDatabase


class DataLoader:
    def __init__(self, uri, user, password):
        """
        Connect to the Neo4j database and other init steps

        Args:
            uri (str): URI of the Neo4j database
            user (str): Username of the Neo4j database
            password (str): Password of the Neo4j database
        """
        self.driver = GraphDatabase.driver(uri, auth=(user, password), encrypted=False)
        self.driver.verify_connectivity()

    def close(self):
        """
        Close the connection to the Neo4j database
        """
        self.driver.close()

    # Define a function to create nodes and relationships in the graph
    def load_transform_file(self, file_path):
        """
        Load the parquet file and transform it into a csv file
        Then load the csv file into neo4j

        Args:
            file_path (str): Path to the parquet file to be loaded
        """

        # Read the parquet file
        trips = pq.read_table(file_path)
        trips = trips.to_pandas()

        # Some data cleaning and filtering
        trips = trips[
            [
                "tpep_pickup_datetime",
                "tpep_dropoff_datetime",
                "PULocationID",
                "DOLocationID",
                "trip_distance",
                "fare_amount",
            ]
        ]

        # Filter out trips that are not in bronx
        bronx = [
            3,
            18,
            20,
            31,
            32,
            46,
            47,
            51,
            58,
            59,
            60,
            69,
            78,
            81,
            94,
            119,
            126,
            136,
            147,
            159,
            167,
            168,
            169,
            174,
            182,
            183,
            184,
            185,
            199,
            200,
            208,
            212,
            213,
            220,
            235,
            240,
            241,
            242,
            247,
            248,
            250,
            254,
            259,
        ]
        trips = trips[trips.iloc[:, 2].isin(bronx) & trips.iloc[:, 3].isin(bronx)]
        trips = trips[trips["trip_distance"] > 0.1]
        trips = trips[trips["fare_amount"] > 2.5]

        # Convert date-time columns to supported format
        trips["tpep_pickup_datetime"] = pd.to_datetime(
            trips["tpep_pickup_datetime"], format="%Y-%m-%d %H:%M:%S"
        )
        trips["tpep_dropoff_datetime"] = pd.to_datetime(
            trips["tpep_dropoff_datetime"], format="%Y-%m-%d %H:%M:%S"
        )

        with self.driver.session() as session:
            unique_locations = set(trips["PULocationID"]).union(set(trips["DOLocationID"]))
            for location_id in unique_locations:
                session.run("MERGE (:Location {name: $loc_id})", loc_id=int(location_id))

            for _index, row in trips.iterrows():
                session.run(
                    """
                    MATCH (start:Location {name: $start_id}), (end:Location {name: $end_id})
                    MERGE (start)-[:TRIP {
                        distance: $distance,
                        fare: $fare,
                        pickup_dt: datetime($pickup),
                        dropoff_dt: datetime($dropoff)
                    }]->(end)
                    """,
                    start_id=int(row["PULocationID"]),
                    end_id=int(row["DOLocationID"]),
                    distance=float(row["trip_distance"]),
                    fare=float(row["fare_amount"]),
                    pickup=row["tpep_pickup_datetime"].isoformat(),
                    dropoff=row["tpep_dropoff_datetime"].isoformat(),
                )


def main():
    total_attempts = 10
    attempt = 0

    # The database takes some time to starup!
    # Try to connect to the database 10 times
    while attempt < total_attempts:
        try:
            password = os.environ.get("GRAPHSTREAM_NEO4J_PASSWORD")
            if not password:
                raise RuntimeError("GRAPHSTREAM_NEO4J_PASSWORD is required")
            data_loader = DataLoader(
                os.environ.get("GRAPHSTREAM_NEO4J_URI", "neo4j://localhost:7687"),
                os.environ.get("GRAPHSTREAM_NEO4J_USER", "neo4j"),
                password,
            )
            data_loader.load_transform_file(
                os.environ.get("GRAPHSTREAM_TAXI_DATA_PATH", "yellow_tripdata_2022-03.parquet")
            )
            data_loader.close()

            attempt = total_attempts

        except Exception as e:
            print(f"(Attempt {attempt + 1}/{total_attempts}) Error: ", e)
            attempt += 1
            time.sleep(10)


if __name__ == "__main__":
    main()
