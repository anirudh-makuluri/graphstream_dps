from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import datetime
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware

from .config import Settings, get_settings
from .kafka_stream import KafkaStreamService, WebSocketHub
from .models import (
    HealthResponse,
    HealthState,
    IngestionStatus,
    Ranking,
    RankingsResponse,
    RouteResponse,
    ServiceHealth,
    StatsResponse,
    Trip,
    TripsResponse,
    Zone,
    ZonesResponse,
)
from .neo4j_repository import Neo4jRepository


def create_app(
    settings: Settings | None = None,
    repository: Neo4jRepository | None = None,
    kafka_service: KafkaStreamService | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    hub = kafka_service.hub if kafka_service else WebSocketHub()
    repo = repository or Neo4jRepository(
        settings.neo4j_uri,
        settings.neo4j_user,
        settings.neo4j_password,
        settings.neo4j_database,
    )
    stream = kafka_service or KafkaStreamService(settings, hub)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        await stream.start()
        try:
            yield
        finally:
            await stream.stop()
            repo.close()

    app = FastAPI(
        title="GraphStream API",
        version="1.0.0",
        description="Secure graph analytics and live trip gateway.",
        lifespan=lifespan,
    )
    app.state.repository = repo
    app.state.kafka_stream = stream
    app.state.websocket_hub = hub
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET"],
        allow_headers=["Accept", "Content-Type"],
    )

    @app.get("/api/health", response_model=HealthResponse)
    async def health() -> HealthResponse:
        neo4j = ServiceHealth(status=HealthState.connected)
        kafka = ServiceHealth(status=HealthState.connected)
        try:
            await run_in_threadpool(repo.verify_connectivity)
        except Exception as exc:
            neo4j = ServiceHealth(status=HealthState.degraded, detail=type(exc).__name__)
        if not settings.kafka_enabled:
            kafka = ServiceHealth(
                status=HealthState.disabled, detail="Consumer disabled by configuration"
            )
        else:
            try:
                await run_in_threadpool(stream.connectivity)
            except Exception as exc:
                kafka = ServiceHealth(status=HealthState.degraded, detail=type(exc).__name__)
        return HealthResponse(
            api=ServiceHealth(status=HealthState.connected), neo4j=neo4j, kafka=kafka
        )

    @app.get("/api/stats", response_model=StatsResponse)
    async def stats() -> StatsResponse:
        values = await _neo4j_call(repo.stats)
        return StatsResponse(**values, ingestion=IngestionStatus(**stream.ingestion_status()))

    @app.get("/api/zones", response_model=ZonesResponse)
    async def zones(
        zone_id: Annotated[int | None, Query(ge=1)] = None,
        min_trip_volume: Annotated[int, Query(ge=0)] = 0,
        sort_by: Literal[
            "zone_id", "trip_volume", "graph_degree", "average_fare", "average_distance"
        ] = "trip_volume",
        sort_order: Literal["asc", "desc"] = "desc",
        limit: Annotated[int, Query(ge=1, le=250)] = 100,
    ) -> ZonesResponse:
        items = await _neo4j_call(
            repo.zones,
            zone_id=zone_id,
            min_trip_volume=min_trip_volume,
            sort_by=sort_by,
            sort_order=sort_order,
            limit=limit,
        )
        return ZonesResponse(items=[Zone(**item) for item in items], total=len(items))

    @app.get("/api/rankings", response_model=RankingsResponse)
    async def rankings(
        weight_property: Literal["distance", "fare"] = "distance",
        max_iterations: Annotated[int, Query(ge=1, le=100)] = 20,
        limit: Annotated[int, Query(ge=1, le=100)] = 20,
    ) -> RankingsResponse:
        rows = await _neo4j_call(
            repo.rankings,
            weight_property=weight_property,
            max_iterations=max_iterations,
            limit=limit,
        )
        return RankingsResponse(
            weight_property=weight_property,
            max_iterations=max_iterations,
            items=[Ranking(rank=index + 1, **row) for index, row in enumerate(rows)],
        )

    @app.get("/api/routes", response_model=RouteResponse)
    async def routes(
        start_zone_id: Annotated[int, Query(ge=1)],
        destination_zone_id: Annotated[int, Query(ge=1)],
    ) -> RouteResponse:
        result = await _neo4j_call(repo.route, start_zone_id, destination_zone_id)
        if result.get("missing"):
            raise HTTPException(
                status_code=404,
                detail={
                    "message": "One or more taxi zones do not exist",
                    "missing": result["missing"],
                },
            )
        path = result["path"]
        found = bool(result["found"])
        return RouteResponse(
            start_zone_id=start_zone_id,
            destination_zone_id=destination_zone_id,
            found=found,
            path=path,
            hops=len(path) - 1 if found else None,
            message=(
                "Start and destination are the same zone."
                if found and start_zone_id == destination_zone_id
                else "Route found."
                if found
                else "No directed trip path connects these zones."
            ),
        )

    @app.get("/api/trips", response_model=TripsResponse)
    async def trips(
        zone_id: Annotated[int | None, Query(ge=1)] = None,
        min_fare: Annotated[float | None, Query(ge=0)] = None,
        max_fare: Annotated[float | None, Query(ge=0)] = None,
        min_distance: Annotated[float | None, Query(ge=0)] = None,
        max_distance: Annotated[float | None, Query(ge=0)] = None,
        start_time: datetime | None = None,
        end_time: datetime | None = None,
        offset: Annotated[int, Query(ge=0)] = 0,
        limit: Annotated[int, Query(ge=1, le=500)] = 100,
    ) -> TripsResponse:
        _validate_range("fare", min_fare, max_fare)
        _validate_range("distance", min_distance, max_distance)
        if start_time and end_time and start_time > end_time:
            raise HTTPException(status_code=422, detail="start_time cannot exceed end_time")
        items, total = await _neo4j_call(
            repo.trips,
            zone_id=zone_id,
            min_fare=min_fare,
            max_fare=max_fare,
            min_distance=min_distance,
            max_distance=max_distance,
            start_time=start_time,
            end_time=end_time,
            offset=offset,
            limit=limit,
        )
        return TripsResponse(
            items=[Trip(**item) for item in items], total=total, offset=offset, limit=limit
        )

    @app.websocket("/ws/trips")
    async def live_trips(websocket: WebSocket) -> None:
        await hub.connect(websocket)
        try:
            while True:
                await websocket.receive_text()
        except WebSocketDisconnect:
            await hub.disconnect(websocket)
        except Exception:
            await hub.disconnect(websocket)

    return app


async def _neo4j_call(function, *args, **kwargs):
    try:
        return await run_in_threadpool(function, *args, **kwargs)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail={"message": "Neo4j operation is unavailable", "error": type(exc).__name__},
        ) from exc


def _validate_range(name: str, minimum: float | None, maximum: float | None) -> None:
    if minimum is not None and maximum is not None and minimum > maximum:
        raise HTTPException(status_code=422, detail=f"min_{name} cannot exceed max_{name}")


app = create_app()
