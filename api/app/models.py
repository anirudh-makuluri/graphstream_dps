from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict


class HealthState(str, Enum):
    connected = "connected"
    degraded = "degraded"
    disabled = "disabled"


class ServiceHealth(BaseModel):
    status: HealthState
    detail: str | None = None


class HealthResponse(BaseModel):
    api: ServiceHealth
    neo4j: ServiceHealth
    kafka: ServiceHealth


class IngestionStatus(BaseModel):
    state: str
    consumer_group: str
    last_event_at: datetime | None = None
    detail: str | None = None


class StatsResponse(BaseModel):
    node_count: int = 0
    trip_count: int = 0
    total_fare: float = 0
    average_distance: float = 0
    latest_pickup_at: datetime | None = None
    ingestion: IngestionStatus


class Zone(BaseModel):
    zone_id: int
    trip_volume: int
    in_degree: int
    out_degree: int
    graph_degree: int
    average_fare: float = 0
    average_distance: float = 0


class ZonesResponse(BaseModel):
    items: list[Zone]
    total: int


class Ranking(BaseModel):
    rank: int
    zone_id: int
    score: float


class RankingsResponse(BaseModel):
    weight_property: str
    max_iterations: int
    items: list[Ranking]


class RouteResponse(BaseModel):
    start_zone_id: int
    destination_zone_id: int
    found: bool
    path: list[int]
    hops: int | None = None
    message: str


class Trip(BaseModel):
    model_config = ConfigDict(coerce_numbers_to_str=True)

    id: str
    pickup_zone_id: int
    destination_zone_id: int
    distance: float
    fare: float
    pickup_at: datetime | None = None
    dropoff_at: datetime | None = None


class TripsResponse(BaseModel):
    items: list[Trip]
    total: int
    offset: int
    limit: int


class LiveTrip(BaseModel):
    event_id: str
    source: str = "replayed NYC TLC dataset"
    trip: Trip
