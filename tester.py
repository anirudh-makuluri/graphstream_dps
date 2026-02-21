"""Environment-backed smoke checks for a running GraphStream Neo4j instance."""

import os
import sys

from neo4j import GraphDatabase

import interface


class TesterConnect:
    def __init__(self, uri: str, user: str, password: str):
        self._driver = GraphDatabase.driver(uri, auth=(user, password))
        self._driver.verify_connectivity()

    def close(self) -> None:
        self._driver.close()

    def counts(self) -> tuple[int, int]:
        with self._driver.session() as session:
            record = session.run(
                """
                CALL () { MATCH (node:Location) RETURN count(node) AS nodes }
                CALL () { MATCH (:Location)-[trip:TRIP]->(:Location) RETURN count(trip) AS trips }
                RETURN nodes, trips
                """
            ).single(strict=True)
            return int(record["nodes"]), int(record["trips"])


def main() -> int:
    uri = os.environ.get("GRAPHSTREAM_NEO4J_URI", "neo4j://localhost:7687")
    user = os.environ.get("GRAPHSTREAM_NEO4J_USER", "neo4j")
    password = os.environ.get("GRAPHSTREAM_NEO4J_PASSWORD")
    if not password:
        print("GRAPHSTREAM_NEO4J_PASSWORD is required for the live smoke test", file=sys.stderr)
        return 2

    connection = TesterConnect(uri, user, password)
    try:
        nodes, trips = connection.counts()
        print(f"Neo4j connectivity: PASS ({nodes} Location nodes, {trips} TRIP relationships)")
    finally:
        connection.close()

    analytics = interface.Interface(uri, user, password)
    try:
        rankings = analytics.pagerank(20, "distance")
        if not rankings:
            print("PageRank: SKIP (empty graph)")
            return 0
        print(f"PageRank: PASS (highest zone {rankings[0]['name']})")
        route = analytics.bfs(rankings[0]["name"], rankings[-1]["name"])
        print(f"BFS: {'PASS' if route else 'NO PATH'}")
    finally:
        analytics.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
