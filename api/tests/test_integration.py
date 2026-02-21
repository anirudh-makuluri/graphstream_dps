import os

import pytest

from api.app.config import Settings
from api.app.neo4j_repository import Neo4jRepository


@pytest.mark.integration
def test_live_neo4j_stats_and_gds_when_explicitly_enabled():
    if os.environ.get("GRAPHSTREAM_RUN_INTEGRATION") != "1":
        pytest.skip("Set GRAPHSTREAM_RUN_INTEGRATION=1 with a populated local environment")
    settings = Settings()
    repository = Neo4jRepository(
        settings.neo4j_uri,
        settings.neo4j_user,
        settings.neo4j_password,
        settings.neo4j_database,
    )
    try:
        repository.verify_connectivity()
        stats = repository.stats()
        assert stats["node_count"] >= 0
        assert stats["trip_count"] >= 0
        if stats["node_count"]:
            rankings = repository.rankings(weight_property="distance", max_iterations=20, limit=5)
            assert rankings
    finally:
        repository.close()
