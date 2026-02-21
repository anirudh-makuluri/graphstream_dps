def test_health_reports_services_independently(client):
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {
        "api": {"status": "connected", "detail": None},
        "neo4j": {"status": "connected", "detail": None},
        "kafka": {"status": "connected", "detail": None},
    }


def test_health_degrades_each_external_service(client, repository, kafka_stream):
    repository.connectivity_error = ConnectionError("neo4j unavailable")
    kafka_stream.error = TimeoutError("kafka unavailable")

    payload = client.get("/api/health").json()

    assert payload["api"]["status"] == "connected"
    assert payload["neo4j"] == {"status": "degraded", "detail": "ConnectionError"}
    assert payload["kafka"] == {"status": "degraded", "detail": "TimeoutError"}


def test_stats_are_repository_values_not_constants(client):
    response = client.get("/api/stats")

    assert response.status_code == 200
    assert response.json()["node_count"] == 42
    assert response.json()["trip_count"] == 1530
    assert response.json()["total_fare"] == 18042.75
    assert response.json()["ingestion"]["state"] == "listening"


def test_stats_handles_neo4j_failure_without_leaking_message(client, repository):
    repository.stats_error = RuntimeError("bolt://user:secret@example")

    response = client.get("/api/stats")

    assert response.status_code == 503
    assert response.json()["detail"] == {
        "message": "Neo4j operation is unavailable",
        "error": "RuntimeError",
    }
    assert "secret" not in response.text


def test_zone_query_validation_and_typed_result(client):
    assert client.get("/api/zones?sort_by=unsafe.property").status_code == 422
    assert client.get("/api/zones?limit=251").status_code == 422

    response = client.get("/api/zones?sort_by=graph_degree&sort_order=asc&limit=10")
    assert response.status_code == 200
    assert response.json()["items"][0]["zone_id"] == 159


def test_rankings_validate_property_iterations_and_limit(client):
    assert client.get("/api/rankings?weight_property=password").status_code == 422
    assert client.get("/api/rankings?max_iterations=0").status_code == 422

    response = client.get("/api/rankings?weight_property=fare&max_iterations=30&limit=1")
    assert response.status_code == 200
    assert response.json() == {
        "weight_property": "fare",
        "max_iterations": 30,
        "items": [{"rank": 1, "zone_id": 159, "score": 3.22825}],
    }


def test_bfs_route_found_same_zone_missing_and_no_path(client):
    found = client.get("/api/routes?start_zone_id=3&destination_zone_id=212")
    assert found.status_code == 200
    assert found.json()["path"] == [3, 159, 212]
    assert found.json()["hops"] == 2

    same = client.get("/api/routes?start_zone_id=3&destination_zone_id=3")
    assert same.json()["path"] == [3]
    assert same.json()["hops"] == 0

    no_path = client.get("/api/routes?start_zone_id=3&destination_zone_id=59")
    assert no_path.status_code == 200
    assert no_path.json()["found"] is False
    assert no_path.json()["hops"] is None

    missing = client.get("/api/routes?start_zone_id=999&destination_zone_id=3")
    assert missing.status_code == 404
    assert missing.json()["detail"]["missing"] == [999]


def test_trip_filters_and_pagination_are_validated(client):
    assert client.get("/api/trips?min_fare=10&max_fare=5").status_code == 422
    assert client.get("/api/trips?min_distance=-1").status_code == 422
    assert client.get("/api/trips?limit=501").status_code == 422

    response = client.get("/api/trips?zone_id=159&offset=0&limit=25")
    assert response.status_code == 200
    assert response.json()["total"] == 1
    assert response.json()["items"][0]["pickup_zone_id"] == 159


def test_websocket_accepts_one_shared_hub_connection(client, app):
    with client.websocket_connect("/ws/trips") as websocket:
        assert app.state.websocket_hub.client_count == 1
        websocket.send_text("keepalive")
    assert app.state.websocket_hub.client_count == 0
