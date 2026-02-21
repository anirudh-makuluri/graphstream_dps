import json

from api.app.kafka_stream import KafkaStreamService


class Message:
    def value(self):
        return json.dumps(
            {
                "PULocationID": 159,
                "DOLocationID": 212,
                "trip_distance": 2.5,
                "fare_amount": 14.25,
                "tpep_pickup_datetime": "2022-03-01T12:00:00",
                "tpep_dropoff_datetime": "2022-03-01T12:08:00",
            }
        ).encode()

    def topic(self):
        return "nyc_taxicab_data"

    def partition(self):
        return 2

    def offset(self):
        return 41


def test_kafka_message_has_stable_deduplication_id_and_replay_label():
    event = KafkaStreamService._decode(Message())

    assert event["event_id"] == "nyc_taxicab_data-2-41"
    assert event["trip"]["id"] == event["event_id"]
    assert event["source"] == "replayed NYC TLC dataset"
    assert event["trip"]["pickup_zone_id"] == 159
