"""Replay filtered NYC TLC yellow taxi trips into Kafka."""

import os
import time

import pandas as pd
import pyarrow.parquet as pq
from confluent_kafka import Producer

BRONX_ZONE_IDS = {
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
}


def load_trips(path: str) -> pd.DataFrame:
    trips = pq.read_table(path).to_pandas()[
        [
            "tpep_pickup_datetime",
            "tpep_dropoff_datetime",
            "PULocationID",
            "DOLocationID",
            "trip_distance",
            "fare_amount",
        ]
    ]
    trips = trips[
        trips["PULocationID"].isin(BRONX_ZONE_IDS)
        & trips["DOLocationID"].isin(BRONX_ZONE_IDS)
        & (trips["trip_distance"] > 0.1)
        & (trips["fare_amount"] > 2.5)
    ].copy()
    trips["tpep_pickup_datetime"] = pd.to_datetime(trips["tpep_pickup_datetime"])
    trips["tpep_dropoff_datetime"] = pd.to_datetime(trips["tpep_dropoff_datetime"])
    return trips


def replay() -> None:
    topic = os.environ.get("GRAPHSTREAM_KAFKA_TOPIC", "nyc_taxicab_data")
    bootstrap_servers = os.environ.get("GRAPHSTREAM_KAFKA_BOOTSTRAP_SERVERS", "localhost:9092")
    path = os.environ.get("GRAPHSTREAM_TAXI_DATA_PATH", "yellow_tripdata_2022-03.parquet")
    interval = float(os.environ.get("GRAPHSTREAM_REPLAY_INTERVAL_SECONDS", "0.25"))
    limit_value = os.environ.get("GRAPHSTREAM_REPLAY_LIMIT")
    producer = Producer({"bootstrap.servers": bootstrap_servers})
    trips = load_trips(path)
    if limit_value:
        limit = int(limit_value)
        if limit < 1:
            raise ValueError("GRAPHSTREAM_REPLAY_LIMIT must be a positive integer")
        trips = trips.head(limit)
    print(f"Replaying {len(trips)} public NYC TLC trip records to {topic}")
    for index, row in enumerate(trips.itertuples(index=False), start=1):
        event = pd.Series(
            {
                "trip_distance": row.trip_distance,
                "PULocationID": row.PULocationID,
                "DOLocationID": row.DOLocationID,
                "fare_amount": row.fare_amount,
                "tpep_pickup_datetime": row.tpep_pickup_datetime.isoformat(),
                "tpep_dropoff_datetime": row.tpep_dropoff_datetime.isoformat(),
            }
        ).to_json()
        producer.produce(topic, key=str(index), value=event.encode("utf-8"))
        producer.poll(0)
        print(f"[{index}/{len(trips)}] replayed trip")
        time.sleep(interval)
    producer.flush()
    print("Replay complete")


if __name__ == "__main__":
    replay()
