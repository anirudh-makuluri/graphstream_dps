param(
    [string]$ConnectUrl = "http://localhost:8083",
    [string]$SecretName = "graphstream-api-secrets"
)

$encodedPassword = kubectl get secret $SecretName -o jsonpath='{.data.NEO4J_PASSWORD}'
if (-not $encodedPassword) {
    throw "Secret '$SecretName' is missing NEO4J_PASSWORD"
}
$password = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($encodedPassword))
$body = @{
    "connector.class" = "streams.kafka.connect.sink.Neo4jSinkConnector"
    topics = "nyc_taxicab_data"
    "neo4j.server.uri" = "bolt://neo4j-service:7687"
    "neo4j.authentication.basic.username" = "neo4j"
    "neo4j.authentication.basic.password" = $password
    "neo4j.topic.cypher.nyc_taxicab_data" = "MERGE (start:Location {name: toInteger(event.PULocationID)}) MERGE (destination:Location {name: toInteger(event.DOLocationID)}) MERGE (start)-[:TRIP {distance: toFloat(event.trip_distance), fare: toFloat(event.fare_amount), pickup_dt: datetime(event.tpep_pickup_datetime), dropoff_dt: datetime(event.tpep_dropoff_datetime)}]->(destination)"
} | ConvertTo-Json -Depth 4

$null = Invoke-RestMethod -Method Put -Uri "$ConnectUrl/connectors/neo4j-sink/config" -ContentType "application/json" -Body $body
$password = $null
Write-Output "Kafka Connect neo4j-sink configured without printing secret values."
