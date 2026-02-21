"""Backward-compatible analytics interface backed by the shared API repository."""

from api.app.neo4j_repository import Neo4jRepository


class Interface:
    def __init__(self, uri: str, user: str, password: str, database: str = "neo4j"):
        self._repository = Neo4jRepository(uri, user, password, database)
        self._repository.verify_connectivity()

    def close(self) -> None:
        self._repository.close()

    def pagerank(self, max_iterations: int, weight_property: str):
        records = self._repository.rankings(
            max_iterations=max_iterations, weight_property=weight_property, limit=250
        )
        if not records:
            return []
        compatible = [{"name": record["zone_id"], "score": record["score"]} for record in records]
        return [compatible[0], compatible[-1]]

    def bfs(self, start_node: int, last_node: int):
        result = self._repository.route(start_node, last_node)
        if not result["found"]:
            return []
        return [{"path": [{"name": zone_id} for zone_id in result["path"]]}]
