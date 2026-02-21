from datetime import UTC, datetime

from neo4j.time import DateTime

from api.app.neo4j_repository import Neo4jRepository


def test_plain_converts_neo4j_temporal_values_to_python_datetime() -> None:
    neo4j_datetime = DateTime(2022, 3, 31, 23, 50, 24, tzinfo=UTC)
    record = {"latest_pickup_at": neo4j_datetime, "path": [neo4j_datetime]}

    result = Neo4jRepository._plain(record)

    assert result == {
        "latest_pickup_at": datetime(2022, 3, 31, 23, 50, 24, tzinfo=UTC),
        "path": [datetime(2022, 3, 31, 23, 50, 24, tzinfo=UTC)],
    }
