#!/usr/bin/env bash
set -euo pipefail

connect_url="${1:-http://localhost:8083}"
secret_name="${2:-graphstream-api-secrets}"

encoded_password="$(kubectl get secret "${secret_name}" -o jsonpath='{.data.NEO4J_PASSWORD}')"
if [[ -z "${encoded_password}" ]]; then
  echo "Secret '${secret_name}' is missing NEO4J_PASSWORD" >&2
  exit 1
fi

export GRAPHSTREAM_CONNECT_PASSWORD="$(printf '%s' "${encoded_password}" | base64 -d)"
unset encoded_password
trap 'unset GRAPHSTREAM_CONNECT_PASSWORD' EXIT

status="$({ python3 - <<'PY'
import json
import os

print(json.dumps({
    "connector.class": "streams.kafka.connect.sink.Neo4jSinkConnector",
    "topics": "nyc_taxicab_data",
    "neo4j.server.uri": "bolt://neo4j-service:7687",
    "neo4j.authentication.basic.username": "neo4j",
    "neo4j.authentication.basic.password": os.environ["GRAPHSTREAM_CONNECT_PASSWORD"],
    "neo4j.topic.cypher.nyc_taxicab_data": (
        "MERGE (start:Location {name: toInteger(event.PULocationID)}) "
        "MERGE (destination:Location {name: toInteger(event.DOLocationID)}) "
        "MERGE (start)-[:TRIP {distance: toFloat(event.trip_distance), "
        "fare: toFloat(event.fare_amount), pickup_dt: datetime(event.tpep_pickup_datetime), "
        "dropoff_dt: datetime(event.tpep_dropoff_datetime)}]->(destination)"
    ),
}))
PY
} | curl --silent --show-error --output /dev/null --write-out '%{http_code}' \
  --request PUT --header 'Content-Type: application/json' --data-binary @- \
  "${connect_url}/connectors/neo4j-sink/config")"

if [[ "${status}" != "200" && "${status}" != "201" ]]; then
  echo "Kafka Connect configuration failed with HTTP ${status}." >&2
  exit 1
fi

echo "Kafka Connect neo4j-sink configured without printing secret values."
