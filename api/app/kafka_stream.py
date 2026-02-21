from __future__ import annotations

import asyncio
import json
from contextlib import suppress
from datetime import UTC, datetime
from typing import Any

from confluent_kafka import Consumer, KafkaError
from confluent_kafka.admin import AdminClient
from fastapi import WebSocket

from .config import Settings


class WebSocketHub:
    def __init__(self) -> None:
        self._clients: set[WebSocket] = set()
        self._lock = asyncio.Lock()

    @property
    def client_count(self) -> int:
        return len(self._clients)

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._clients.add(websocket)

    async def disconnect(self, websocket: WebSocket) -> None:
        async with self._lock:
            self._clients.discard(websocket)

    async def broadcast(self, event: dict[str, Any]) -> None:
        async with self._lock:
            clients = tuple(self._clients)
        failed: list[WebSocket] = []
        for client in clients:
            try:
                await client.send_json(event)
            except Exception:
                failed.append(client)
        if failed:
            async with self._lock:
                self._clients.difference_update(failed)


class KafkaStreamService:
    """One application-owned consumer fans events out to all browser clients."""

    def __init__(self, settings: Settings, hub: WebSocketHub) -> None:
        self.settings = settings
        self.hub = hub
        self.last_event_at: datetime | None = None
        self.error: str | None = None
        self.running = False
        self._consumer: Consumer | None = None
        self._task: asyncio.Task[None] | None = None

    async def start(self) -> None:
        if not self.settings.kafka_enabled or self._task:
            return
        self._consumer = Consumer(
            {
                "bootstrap.servers": self.settings.kafka_bootstrap_servers,
                "group.id": self.settings.kafka_consumer_group,
                "auto.offset.reset": "latest",
                "enable.auto.commit": True,
                "client.id": "graphstream-websocket-api",
            }
        )
        self._consumer.subscribe([self.settings.kafka_topic])
        self.running = True
        self._task = asyncio.create_task(self._consume(), name="kafka-live-trip-consumer")

    async def stop(self) -> None:
        self.running = False
        if self._task:
            self._task.cancel()
            with suppress(asyncio.CancelledError):
                await self._task
            self._task = None
        if self._consumer:
            await asyncio.to_thread(self._consumer.close)
            self._consumer = None

    async def _consume(self) -> None:
        assert self._consumer is not None
        while self.running:
            try:
                message = await asyncio.to_thread(self._consumer.poll, 0.75)
                if message is None:
                    continue
                if message.error():
                    if message.error().code() != KafkaError._PARTITION_EOF:
                        self.error = str(message.error())
                    continue
                event = self._decode(message)
                self.last_event_at = datetime.now(UTC)
                self.error = None
                await self.hub.broadcast(event)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                self.error = type(exc).__name__
                await asyncio.sleep(1)

    @staticmethod
    def _decode(message: Any) -> dict[str, Any]:
        payload = json.loads(message.value().decode("utf-8"))
        event_id = f"{message.topic()}-{message.partition()}-{message.offset()}"
        pickup = payload.get("PULocationID", payload.get("pickup_zone_id"))
        destination = payload.get("DOLocationID", payload.get("destination_zone_id"))
        return {
            "event_id": event_id,
            "source": "replayed NYC TLC dataset",
            "trip": {
                "id": event_id,
                "pickup_zone_id": int(pickup),
                "destination_zone_id": int(destination),
                "distance": float(payload.get("trip_distance", payload.get("distance", 0))),
                "fare": float(payload.get("fare_amount", payload.get("fare", 0))),
                "pickup_at": payload.get("tpep_pickup_datetime", payload.get("pickup_at")),
                "dropoff_at": payload.get("tpep_dropoff_datetime", payload.get("dropoff_at")),
            },
        }

    def connectivity(self) -> None:
        if not self.settings.kafka_enabled:
            return
        AdminClient({"bootstrap.servers": self.settings.kafka_bootstrap_servers}).list_topics(
            timeout=2
        )

    def ingestion_status(self) -> dict[str, Any]:
        if not self.settings.kafka_enabled:
            state = "disabled"
        elif self.error:
            state = "degraded"
        elif self.running:
            state = "listening"
        else:
            state = "stopped"
        return {
            "state": state,
            "consumer_group": self.settings.kafka_consumer_group,
            "last_event_at": self.last_event_at,
            "detail": self.error,
        }
