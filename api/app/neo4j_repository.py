from __future__ import annotations

from contextlib import suppress
from datetime import datetime
from typing import Any
from uuid import uuid4

from neo4j import GraphDatabase

WEIGHT_PROPERTIES = {"distance", "fare"}
ZONE_SORT_FIELDS = {
    "zone_id": "zone_id",
    "trip_volume": "trip_volume",
    "graph_degree": "graph_degree",
    "average_fare": "average_fare",
    "average_distance": "average_distance",
}


class Neo4jRepository:
    """Single home for parameterized graph reads and safe GDS projections."""

    def __init__(self, uri: str, user: str, password: str, database: str = "neo4j"):
        self._driver = GraphDatabase.driver(
            uri,
            auth=(user, password),
            connection_timeout=3,
            max_connection_lifetime=300,
        )
        self._database = database

    def close(self) -> None:
        self._driver.close()

    def verify_connectivity(self) -> None:
        self._driver.verify_connectivity()

    def stats(self) -> dict[str, Any]:
        query = """
        CALL { MATCH (n:Location) RETURN count(n) AS node_count }
        CALL {
          MATCH (:Location)-[trip:TRIP]->(:Location)
          RETURN count(trip) AS trip_count,
                 coalesce(sum(toFloat(trip.fare)), 0.0) AS total_fare,
                 coalesce(avg(toFloat(trip.distance)), 0.0) AS average_distance,
                 max(trip.pickup_dt) AS latest_pickup_at
        }
        RETURN node_count, trip_count, total_fare, average_distance, latest_pickup_at
        """
        with self._driver.session(database=self._database) as session:
            record = session.run(query).single(strict=True)
            return self._plain(record)

    def zones(
        self,
        *,
        zone_id: int | None,
        min_trip_volume: int,
        sort_by: str,
        sort_order: str,
        limit: int,
    ) -> list[dict[str, Any]]:
        sort_expression = ZONE_SORT_FIELDS[sort_by]
        direction = "ASC" if sort_order == "asc" else "DESC"
        query = f"""
        MATCH (zone:Location)
        WHERE $zone_id IS NULL OR zone.name = $zone_id
        CALL {{
          WITH zone
          OPTIONAL MATCH (zone)-[outgoing:TRIP]->(:Location)
          RETURN count(outgoing) AS out_degree
        }}
        CALL {{
          WITH zone
          OPTIONAL MATCH (:Location)-[incoming:TRIP]->(zone)
          RETURN count(incoming) AS in_degree
        }}
        CALL {{
          WITH zone
          OPTIONAL MATCH (zone)-[trip:TRIP]-(neighbor:Location)
          RETURN count(trip) AS trip_volume,
                 count(DISTINCT neighbor) AS graph_degree,
                 coalesce(avg(toFloat(trip.fare)), 0.0) AS average_fare,
                 coalesce(avg(toFloat(trip.distance)), 0.0) AS average_distance
        }}
        WITH toInteger(zone.name) AS zone_id, trip_volume, in_degree, out_degree,
             graph_degree, average_fare, average_distance
        WHERE trip_volume >= $min_trip_volume
        RETURN zone_id, trip_volume, in_degree, out_degree, graph_degree,
               average_fare, average_distance
        ORDER BY {sort_expression} {direction}, zone_id ASC
        LIMIT $limit
        """
        params = {
            "zone_id": zone_id,
            "min_trip_volume": min_trip_volume,
            "limit": limit,
        }
        with self._driver.session(database=self._database) as session:
            return [self._plain(record) for record in session.run(query, **params)]

    def rankings(
        self, *, weight_property: str, max_iterations: int, limit: int
    ) -> list[dict[str, Any]]:
        if weight_property not in WEIGHT_PROPERTIES:
            raise ValueError("Unsupported PageRank weight property")
        graph_name = f"graphstream_rank_{uuid4().hex}"
        projection = f"""
        CALL gds.graph.project(
          $graph_name,
          'Location',
          {{TRIP: {{properties: ['{weight_property}']}}}}
        ) YIELD graphName
        RETURN graphName
        """
        rank_query = """
        CALL gds.pageRank.stream($graph_name, {
          maxIterations: $max_iterations,
          relationshipWeightProperty: $weight_property
        })
        YIELD nodeId, score
        RETURN toInteger(gds.util.asNode(nodeId).name) AS zone_id, score
        ORDER BY score DESC, zone_id ASC
        LIMIT $limit
        """
        with self._driver.session(database=self._database) as session:
            try:
                session.run(projection, graph_name=graph_name).consume()
                return [
                    self._plain(record)
                    for record in session.run(
                        rank_query,
                        graph_name=graph_name,
                        max_iterations=max_iterations,
                        weight_property=weight_property,
                        limit=limit,
                    )
                ]
            finally:
                with suppress(Exception):
                    session.run(
                        "CALL gds.graph.drop($graph_name, false) YIELD graphName RETURN graphName",
                        graph_name=graph_name,
                    ).consume()

    def route(self, start_zone_id: int, destination_zone_id: int) -> dict[str, Any]:
        with self._driver.session(database=self._database) as session:
            existence = session.run(
                """
                OPTIONAL MATCH (start:Location {name: $start})
                OPTIONAL MATCH (destination:Location {name: $destination})
                RETURN start IS NOT NULL AS start_exists,
                       destination IS NOT NULL AS destination_exists
                """,
                start=start_zone_id,
                destination=destination_zone_id,
            ).single(strict=True)
            if not existence["start_exists"] or not existence["destination_exists"]:
                return {
                    "found": False,
                    "missing": [
                        zone
                        for zone, exists in (
                            (start_zone_id, existence["start_exists"]),
                            (destination_zone_id, existence["destination_exists"]),
                        )
                        if not exists
                    ],
                    "path": [],
                }
            if start_zone_id == destination_zone_id:
                return {"found": True, "missing": [], "path": [start_zone_id]}

            graph_name = f"graphstream_bfs_{uuid4().hex}"
            try:
                session.run(
                    """
                    CALL gds.graph.project($graph_name, 'Location', 'TRIP')
                    YIELD graphName RETURN graphName
                    """,
                    graph_name=graph_name,
                ).consume()
                record = session.run(
                    """
                    MATCH (start:Location {name: $start}),
                          (destination:Location {name: $destination})
                    CALL gds.bfs.stream($graph_name, {
                      sourceNode: start,
                      targetNodes: [destination]
                    })
                    YIELD path
                    RETURN [node IN nodes(path) | toInteger(node.name)] AS path
                    LIMIT 1
                    """,
                    graph_name=graph_name,
                    start=start_zone_id,
                    destination=destination_zone_id,
                ).single()
                path = list(record["path"]) if record else []
                return {"found": bool(path), "missing": [], "path": path}
            finally:
                with suppress(Exception):
                    session.run(
                        "CALL gds.graph.drop($graph_name, false) YIELD graphName RETURN graphName",
                        graph_name=graph_name,
                    ).consume()

    def trips(
        self,
        *,
        zone_id: int | None,
        min_fare: float | None,
        max_fare: float | None,
        min_distance: float | None,
        max_distance: float | None,
        start_time: datetime | None,
        end_time: datetime | None,
        offset: int,
        limit: int,
    ) -> tuple[list[dict[str, Any]], int]:
        where = """
          ($zone_id IS NULL OR start.name = $zone_id OR destination.name = $zone_id)
          AND ($min_fare IS NULL OR toFloat(trip.fare) >= $min_fare)
          AND ($max_fare IS NULL OR toFloat(trip.fare) <= $max_fare)
          AND ($min_distance IS NULL OR toFloat(trip.distance) >= $min_distance)
          AND ($max_distance IS NULL OR toFloat(trip.distance) <= $max_distance)
          AND ($start_time IS NULL OR trip.pickup_dt >= datetime($start_time))
          AND ($end_time IS NULL OR trip.pickup_dt <= datetime($end_time))
        """
        params = {
            "zone_id": zone_id,
            "min_fare": min_fare,
            "max_fare": max_fare,
            "min_distance": min_distance,
            "max_distance": max_distance,
            "start_time": start_time.isoformat() if start_time else None,
            "end_time": end_time.isoformat() if end_time else None,
            "offset": offset,
            "limit": limit,
        }
        count_query = f"""
        MATCH (start:Location)-[trip:TRIP]->(destination:Location)
        WHERE {where}
        RETURN count(trip) AS total
        """
        data_query = f"""
        MATCH (start:Location)-[trip:TRIP]->(destination:Location)
        WHERE {where}
        RETURN elementId(trip) AS id,
               toInteger(start.name) AS pickup_zone_id,
               toInteger(destination.name) AS destination_zone_id,
               coalesce(toFloat(trip.distance), 0.0) AS distance,
               coalesce(toFloat(trip.fare), 0.0) AS fare,
               trip.pickup_dt AS pickup_at,
               trip.dropoff_dt AS dropoff_at
        ORDER BY trip.pickup_dt DESC, id DESC
        SKIP $offset LIMIT $limit
        """
        with self._driver.session(database=self._database) as session:
            total = int(session.run(count_query, **params).single(strict=True)["total"])
            items = [self._plain(record) for record in session.run(data_query, **params)]
            return items, total

    @staticmethod
    def _plain(record: Any) -> dict[str, Any]:
        return {key: Neo4jRepository._native(record[key]) for key in record.keys()}

    @staticmethod
    def _native(value: Any) -> Any:
        """Convert driver-specific values before they reach Pydantic models."""
        to_native = getattr(value, "to_native", None)
        if callable(to_native):
            return to_native()
        if isinstance(value, list):
            return [Neo4jRepository._native(item) for item in value]
        if isinstance(value, tuple):
            return tuple(Neo4jRepository._native(item) for item in value)
        if isinstance(value, dict):
            return {
                key: Neo4jRepository._native(item) for key, item in value.items()
            }
        return value
