# Neo4j + Kafka Taxi Graph Pipeline

This repository provides a graph analytics workflow around NYC Yellow Taxi data using Neo4j Graph Data Science (GDS), with optional Kafka/Kubernetes components for streaming integration.

## Repository Structure

- `data_loader.py` — Loads parquet taxi data, filters Bronx trips, and writes graph data to Neo4j.
- `interface.py` — Provides graph analytics functions (`pagerank`, `bfs`) using Neo4j GDS.
- `Dockerfile` — Builds a Neo4j + Python image, installs GDS, downloads data, and preloads graph data.
- `zookeeper-setup.yaml` — Kubernetes Service + Deployment for ZooKeeper.
- `kafka-setup.yaml` — Kubernetes Service + Deployment for Kafka broker.
- `kafka-neo4j-connector.yaml` — Kubernetes Deployment + Service for Kafka Connect with Neo4j connector image.
- `neo4j-values.yaml` — Helm values file for deploying Neo4j with GDS plugin.

## Data Model

The loader creates:

- `(:Location {name: <taxi_zone_id>})`
- `(:Location)-[:TRIP {distance, fare, pickup_dt, dropoff_dt}]->(:Location)`

Source file:
- `yellow_tripdata_2022-03.parquet`

Filtering logic (in `data_loader.py`):
- Keep selected columns only
- Restrict pickup/dropoff to Bronx zone IDs
- Filter out very short or low-fare trips

## Prerequisites

Choose one path:

### Path A: Docker-only
- Docker Desktop installed

### Path B: Kubernetes + Helm
- Kubernetes cluster (local or cloud)
- `kubectl`
- `helm`

---

## Quick Start (Docker)

From repo root:

```bash
cp .env.example .env
```

Load `.env` in PowerShell and build with build args:

```powershell
Get-Content .env | ForEach-Object {
  if ($_ -match '^\s*([^#][^=]*)=(.*)$') {
    Set-Item -Path ("Env:" + $matches[1].Trim()) -Value $matches[2].Trim()
  }
}

docker build `
  --build-arg GITHUB_TOKEN=$env:GITHUB_TOKEN `
  --build-arg NEO4J_AUTH=$env:NEO4J_AUTH `
  -t dps-neo4j .

docker run -d --name dps-neo4j --env-file .env -p 7474:7474 -p 7687:7687 dps-neo4j
```

Then open:
- Neo4j Browser: http://localhost:7474

Default auth in current image setup:
- Username: `neo4j`
- Password: value from `NEO4J_AUTH` in `.env` (format: `neo4j/<password>`)

## Query sanity checks

In Neo4j Browser:

```cypher
MATCH (n:Location) RETURN count(n);
```

```cypher
MATCH ()-[r:TRIP]->() RETURN count(r);
```

---

## Quick Start (Kubernetes)

### 1) Deploy ZooKeeper

```bash
kubectl apply -f zookeeper-setup.yaml
```

### 2) Deploy Kafka

```bash
kubectl apply -f kafka-setup.yaml
```

### 3) Deploy Kafka Connect (Neo4j connector image)

```bash
kubectl apply -f kafka-neo4j-connector.yaml
```

### 4) Deploy Neo4j via Helm values

```bash
helm repo add neo4j https://helm.neo4j.com/neo4j
helm repo update
helm install my-neo4j neo4j/neo4j -f neo4j-values.yaml
```

Check resources:

```bash
kubectl get pods
kubectl get svc
```

---

## Using the Python Interface

`interface.py` exposes:

- `pagerank(max_iterations, weight_property)`
  - Builds `Location` + `TRIP` into GDS graph `tripGraph`
  - Runs weighted PageRank
  - Returns highest and lowest ranked locations

- `bfs(start_node, last_node)`
  - Builds the graph and runs BFS path search
  - Returns path(s) between two location IDs

Example usage:

```python
from interface import Interface

db = Interface("neo4j://localhost:7687", "neo4j", "<password>")
print(db.pagerank(20, "distance"))
print(db.bfs(3, 247))
db.close()
```

---

## Configuration Notes

- Create `.env` from `.env.example` and set your local values before building.
- The Docker image now expects build args:
  - `GITHUB_TOKEN`
  - `NEO4J_AUTH`

- There can still be different Neo4j passwords by environment:
  - `.env` / Docker build-run flow: local image auth
  - `neo4j-values.yaml`: Helm deployment auth
- Align credentials before running mixed Docker/K8s workflows.

- `Dockerfile` clones an external repository during build.
  - Prefer replacing this with local `COPY` for reproducible builds.

---

## Troubleshooting

- Neo4j not ready yet:
  - Wait 20–60 seconds after container/pod start and retry.
- GDS procedures unavailable:
  - Confirm plugin installed and Neo4j restarted.
- Kafka cannot connect to ZooKeeper:
  - Verify `zookeeper-service:2181` is reachable from Kafka pod.
- Connector not reachable:
  - Check service and deployment status for `kafka-neo4j-connector`.

