from __future__ import annotations

from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

from api.app.config import Settings
from api.app.kafka_stream import WebSocketHub
from api.app.main import create_app


class FakeRepository:
    def __init__(self) -> None:
        self.closed = False
        self.connectivity_error: Exception | None = None
        self.stats_error: Exception | None = None

    def close(self) -> None:
        self.closed = True

    def verify_connectivity(self) -> None:
        if self.connectivity_error:
            raise self.connectivity_error

    def stats(self):
        if self.stats_error:
            raise self.stats_error
        return {
            "node_count": 42,
            "trip_count": 1530,
            "total_fare": 18_042.75,
            "average_distance": 2.84,
            "latest_pickup_at": datetime(2022, 3, 31, 12, 0, tzinfo=UTC),
        }

    def zones(self, **kwargs):
        return [
            {
                "zone_id": 159,
                "trip_volume": 210,
                "in_degree": 99,
                "out_degree": 111,
                "graph_degree": 25,
                "average_fare": 13.4,
                "average_distance": 2.7,
            }
        ][: kwargs["limit"]]

    def rankings(self, **kwargs):
        return [
            {"zone_id": 159, "score": 3.22825},
            {"zone_id": 212, "score": 2.413},
        ][: kwargs["limit"]]

    def route(self, start_zone_id: int, destination_zone_id: int):
        if start_zone_id == 999:
            return {"found": False, "missing": [999], "path": []}
        if start_zone_id == destination_zone_id:
            return {"found": True, "missing": [], "path": [start_zone_id]}
        if destination_zone_id == 59:
            return {"found": False, "missing": [], "path": []}
        return {
            "found": True,
            "missing": [],
            "path": [start_zone_id, 159, destination_zone_id],
        }

    def trips(self, **kwargs):
        return (
            [
                {
                    "id": "trip-1",
                    "pickup_zone_id": 159,
                    "destination_zone_id": 212,
                    "distance": 2.4,
                    "fare": 14.5,
                    "pickup_at": datetime(2022, 3, 31, tzinfo=UTC),
                    "dropoff_at": datetime(2022, 3, 31, 0, 9, tzinfo=UTC),
                }
            ],
            1,
        )


class FakeKafkaStream:
    def __init__(self) -> None:
        self.hub = WebSocketHub()
        self.error: Exception | None = None
        self.started = False

    async def start(self) -> None:
        self.started = True

    async def stop(self) -> None:
        self.started = False

    def connectivity(self) -> None:
        if self.error:
            raise self.error

    def ingestion_status(self):
        return {
            "state": "listening",
            "consumer_group": "graphstream-live-api-test",
            "last_event_at": None,
            "detail": None,
        }


@pytest.fixture
def repository():
    return FakeRepository()


@pytest.fixture
def kafka_stream():
    return FakeKafkaStream()


@pytest.fixture
def app(repository, kafka_stream):
    settings = Settings(
        _env_file=None,
        neo4j_password="unit-test-only",
        kafka_enabled=True,
        cors_origins=["http://localhost:4200"],
    )
    return create_app(settings, repository, kafka_stream)


@pytest.fixture
def client(app):
    with TestClient(app) as test_client:
        yield test_client
