# NYC Taxi Data Streaming Pipeline with Neo4j & Kafka

A highly scalable and highly available data processing pipeline that streams NYC Yellow Taxi data through Kafka into Neo4j for near real-time graph analytics using Graph Data Science (GDS) algorithms.

## Architecture Overview

This pipeline demonstrates how to create a distributed data processing system using:
- **Kubernetes (Minikube)**: Container orchestration
- **Kafka + Zookeeper**: Distributed streaming platform for data ingestion
- **Kafka Connect**: Bridge between Kafka and Neo4j with the Neo4j Sink Connector
- **Neo4j + GDS**: Graph database for storage and analytics
- **Python**: Data producer and analytics interface

### Data Flow
```
Data Producer → Kafka Topic → Kafka Connect → Neo4j Graph → Analytics Interface
```

## Repository Structure

- `data_producer.py` — Streams parquet taxi data to Kafka topic `nyc_taxicab_data`
- `data_loader.py` — Batch loads parquet taxi data directly into Neo4j (alternative to streaming)
- `interface.py` — Provides graph analytics functions (`pagerank`, `bfs`) using Neo4j GDS
- `tester.py` — Validates data loading and tests analytics functions
- `zookeeper-setup.yaml` — Kubernetes Service + Deployment for Zookeeper
- `kafka-setup.yaml` — Kubernetes Service + Deployment for Kafka broker
- `kafka-neo4j-connector.yaml` — Kubernetes Deployment + Service for Kafka Connect with Neo4j connector
- `neo4j-values.yaml` — Helm values for deploying Neo4j with GDS plugin
- `neo4j-service.yaml` — Kubernetes Service to expose Neo4j within the cluster
- `Dockerfile` — Builds Neo4j image with Python, GDS plugin, and preloaded data

## Data Model

The pipeline creates the following graph structure in Neo4j:

- **Nodes**: `(:Location {name: <taxi_zone_id>})`
- **Relationships**: `(:Location)-[:TRIP {distance, fare, pickup_dt, dropoff_dt}]->(:Location)`

**Data Source**: `yellow_tripdata_2022-03.parquet` from NYC TLC Trip Record Data

**Filtering Logic**:
- Only taxi trips within Bronx zone IDs
- Trip distance > 0.1 miles
- Fare amount > $2.50
- Selected columns: pickup/dropoff times, location IDs, distance, fare

---

## Prerequisites

### Required Tools
- **Minikube**: Lightweight Kubernetes for local development
- **kubectl**: Kubernetes command-line tool
- **Helm**: Kubernetes package manager
- **Docker**: Container runtime
- **Python 3.x**: For running producer and analytics scripts

### Python Dependencies
```bash
pip install confluent-kafka pandas pyarrow neo4j
```

---

## Setup Instructions

### Step 1: Start Minikube with Sufficient Resources

Minikube requires increased resources to run all components:

```bash
minikube start --cpus=4 --memory=8192
```

Verify Minikube is running:
```bash
minikube status
```

---

### Step 2: Deploy Zookeeper and Kafka

**Deploy Zookeeper** (required for Kafka coordination):

```bash
kubectl apply -f zookeeper-setup.yaml
```

**Deploy Kafka broker**:

```bash
kubectl apply -f kafka-setup.yaml
```

**Verify deployments**:

```bash
kubectl get pods
kubectl get svc
```

Wait until both pods show `Running` status before proceeding.

---

### Step 3: Deploy Neo4j via Helm

**Add Neo4j Helm repository**:

```bash
helm repo add neo4j https://helm.neo4j.com/neo4j
helm repo update
```

**Install Neo4j with custom values**:

```bash
helm install my-neo4j neo4j/neo4j -f neo4j-values.yaml
```

The `neo4j-values.yaml` configures:
- Password: `project1phase2`
- GDS plugin installation
- Resource limits and persistent storage

**Deploy Neo4j service** (for internal cluster communication):

```bash
kubectl apply -f neo4j-service.yaml
```

**Verify Neo4j deployment**:

```bash
kubectl get pods | grep neo4j
```

Wait for the Neo4j pod to be ready (this may take 1-2 minutes).

---

### Step 4: Deploy Kafka Connect with Neo4j Connector

**Deploy Kafka Connect**:

```bash
kubectl apply -f kafka-neo4j-connector.yaml
```

This deploys a custom image (`veedata/kafka-neo4j-connect`) with the Neo4j Sink Connector pre-installed.

**Verify deployment**:

```bash
kubectl get pods | grep kafka-neo4j-connector
```

**Configure the Neo4j Sink Connector**:

Once the Kafka Connect pod is running, you need to create the connector configuration. First, port-forward the Kafka Connect service:

```bash
kubectl port-forward svc/kafka-neo4j-connector-service 8083:8083
```

Then, in a new terminal, create the connector via REST API:

```bash
curl -X POST http://localhost:8083/connectors \
  -H "Content-Type: application/json" \
  -d '{
    "name": "neo4j-sink",
    "config": {
      "connector.class": "streams.kafka.connect.sink.Neo4jSinkConnector",
      "topics": "nyc_taxicab_data",
      "neo4j.server.uri": "bolt://neo4j-service:7687",
      "neo4j.authentication.basic.username": "neo4j",
      "neo4j.authentication.basic.password": "project1phase2",
      "neo4j.topic.cypher.nyc_taxicab_data": "MERGE (start:Location {name: toInteger(event.PULocationID)}) MERGE (end:Location {name: toInteger(event.DOLocationID)}) CREATE (start)-[:TRIP {distance: toFloat(event.trip_distance), fare: toFloat(event.fare_amount)}]->(end)"
    }
  }'
```

**Verify connector is running**:

```bash
curl http://localhost:8083/connectors/neo4j-sink/status
```

---

### Step 5: Expose Ports for External Access

To access Neo4j Browser and allow the data producer to send messages to Kafka, you need to forward the necessary ports:

**Expose Neo4j Browser (port 7474) and Bolt (port 7687)**:

```bash
kubectl port-forward svc/neo4j-service 7474:7474 7687:7687
```

**In a new terminal, expose Kafka (port 9092)**:

```bash
kubectl port-forward svc/kafka-service 9092:9092
```

Keep these port-forward commands running in separate terminals.

**Access Neo4j Browser**:

Open http://localhost:7474 in your web browser.

- Username: `neo4j`
- Password: `project1phase2`

---

### Step 6: Run the Data Producer

With all services running and ports forwarded, start streaming data to Kafka:

```bash
python data_producer.py
```

The producer will:
- Read `yellow_tripdata_2022-03.parquet`
- Filter Bronx taxi trips
- Stream records to Kafka topic `nyc_taxicab_data` every 0.25 seconds
- Kafka Connect will automatically consume and write to Neo4j

**Monitor progress** in the terminal output. You should see messages like:
```
1
Message sent to Kafka: b'{"trip_distance":1.2,"PULocationID":42,"DOLocationID":74,"fare_amount":8.5}'
```

---

### Step 7: Verify Data in Neo4j

Once data starts flowing, verify in Neo4j Browser:

**Check node count** (should eventually be 42 unique Bronx locations):
```cypher
MATCH (n:Location) RETURN count(n);
```

**Check relationship count** (should be 1530 trips):
```cypher
MATCH ()-[r:TRIP]->() RETURN count(r);
```

**Visualize a sample**:
```cypher
MATCH (start:Location)-[trip:TRIP]->(end:Location)
RETURN start, trip, end
LIMIT 50;
```

---

## Using the Analytics Interface

The `interface.py` file provides two graph analytics functions:

### PageRank Algorithm

Identifies the most important/connected taxi zones:

```python
from interface import Interface

db = Interface("neo4j://localhost:7687", "neo4j", "project1phase2")

# Run PageRank with max 20 iterations, weighted by distance
result = db.pagerank(max_iterations=20, weight_property="distance")
print("Highest ranked:", result[0])
print("Lowest ranked:", result[1])

db.close()
```

Returns the highest and lowest ranked locations.

### Breadth-First Search (BFS)

Finds the shortest path between two taxi zones:

```python
from interface import Interface

db = Interface("neo4j://localhost:7687", "neo4j", "project1phase2")

# Find path from location 3 to location 247
paths = db.bfs(start_node=3, last_node=247)
print("Paths found:", paths)

db.close()
```

Returns a list of paths with location names.

---

## Testing the Setup

Run the automated tests:

```bash
python tester.py
```

The tester will:
1. Wait for Neo4j to be available
2. Verify node and relationship counts
3. Test PageRank implementation
4. Test BFS implementation

Expected output:
```
Server is running
----------------------------------
Testing if data is loaded into the database
    Count of Nodes is correct: PASS
    Count of Edges is correct: PASS
```

---

## Alternative: Docker-Only Setup (Without Streaming)

If you want to test Neo4j and the data model without the full Kubernetes streaming pipeline:

### 1. Setup Environment Variables

```bash
cp .env.example .env
```

Edit `.env` and add:
```
GITHUB_TOKEN=your_github_token_here
NEO4J_AUTH=neo4j/project1phase2
```

### 2. Build and Run Docker Container

Load environment variables (PowerShell):

```powershell
Get-Content .env | ForEach-Object {
  if ($_ -match '^\s*([^#][^=]*)=(.*)$') {
    Set-Item -Path ("Env:" + $matches[1].Trim()) -Value $matches[2].Trim()
  }
}
```

Build the image:

```powershell
docker build `
  --build-arg GITHUB_TOKEN=$env:GITHUB_TOKEN `
  --build-arg NEO4J_AUTH=$env:NEO4J_AUTH `
  -t dps-neo4j .
```

Run the container:

```powershell
docker run -d --name dps-neo4j --env-file .env -p 7474:7474 -p 7687:7687 dps-neo4j
```

The Dockerfile will automatically load data during build using `data_loader.py`.

Access Neo4j Browser at http://localhost:7474

---

## Troubleshooting

### Minikube Issues

**Insufficient resources**:
```bash
minikube delete
minikube start --cpus=4 --memory=8192
```

**Check logs**:
```bash
kubectl logs <pod-name>
```

### Kafka Connection Issues

**Verify Kafka is reachable**:
```bash
kubectl exec -it <kafka-pod-name> -- kafka-topics --list --bootstrap-server localhost:9092
```

**Check advertised listeners** in `kafka-setup.yaml`:
- Must include both `PLAINTEXT://localhost:9092` and `PLAINTEXT_INTERNAL://kafka-service:29092`

### Neo4j Not Accessible

**Check pod status**:
```bash
kubectl get pods | grep neo4j
kubectl describe pod <neo4j-pod-name>
```

**Wait for initialization**: Neo4j can take 1-2 minutes to fully start with GDS plugin.

### Kafka Connect Issues

**Check connector status**:
```bash
curl http://localhost:8083/connectors/neo4j-sink/status
```

**View connector logs**:
```bash
kubectl logs <kafka-neo4j-connector-pod-name>
```

**Common issues**:
- Connector not created: Make sure to POST the connector configuration (Step 4)
- Authentication failed: Verify Neo4j password matches in both `neo4j-values.yaml` and connector config
- Topic not found: Ensure data producer has created the topic or enable auto-create in Kafka config

### Data Producer Issues

**Module not found**:
```bash
pip install confluent-kafka pandas pyarrow
```

**Cannot connect to Kafka**:
- Verify port-forward is running: `kubectl port-forward svc/kafka-service 9092:9092`
- Check Kafka pod is running: `kubectl get pods | grep kafka`

**Parquet file not found**:
- Download from: https://d37ci6vzurychx.cloudfront.net/trip-data/yellow_tripdata_2022-03.parquet
- Place in the same directory as `data_producer.py`

---

## Cleanup

To remove all deployed resources:

```bash
# Remove Helm deployment
helm uninstall my-neo4j

# Remove Kubernetes resources
kubectl delete -f kafka-neo4j-connector.yaml
kubectl delete -f kafka-setup.yaml
kubectl delete -f zookeeper-setup.yaml
kubectl delete -f neo4j-service.yaml

# Stop Minikube
minikube stop

# (Optional) Delete Minikube cluster
minikube delete
```

To remove Docker container:

```powershell
docker stop dps-neo4j
docker rm dps-neo4j
docker rmi dps-neo4j
```

---

## Configuration Reference

### Neo4j Configuration (neo4j-values.yaml)
- Password: `project1phase2`
- GDS Plugin: Enabled
- CPU: 500m request, 1000m limit
- Memory: 1Gi request, 2Gi limit

### Kafka Configuration (kafka-setup.yaml)
- Broker ID: 1
- Zookeeper: `zookeeper-service:2181`
- Topic Auto-create: Enabled
- Replication Factor: 1 (suitable for single-broker development)

### Data Producer Configuration (data_producer.py)
- Topic: `nyc_taxicab_data`
- Bootstrap Server: `localhost:9092`
- Message Interval: 0.25 seconds
- Filter: Bronx zones only

---

## Architecture Notes

**Why Kubernetes?**
- Orchestrates multiple distributed components
- Provides service discovery and load balancing
- Enables horizontal scaling for production deployments

**Why Kafka?**
- Decouples data producers from consumers
- Handles high-throughput streaming
- Provides durability and replay capabilities
- Enables multiple consumers for the same data stream

**Why Neo4j Graph Database?**
- Optimized for relationship-heavy queries
- Native graph algorithms (PageRank, BFS, etc.) via GDS
- Visual exploration of connected data
- Efficient traversal operations

**Why Kafka Connect?**
- Declarative data pipelines without custom code
- Built-in fault tolerance and scalability
- Neo4j Sink Connector handles Cypher translation
- Simplifies integration between Kafka and Neo4j

