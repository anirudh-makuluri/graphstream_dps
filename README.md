# GraphStream

**Real-Time Mobility Analytics Platform**

GraphStream turns a Kafka-to-Neo4j NYC taxi pipeline into a usable full-stack product. An Angular application presents graph-derived metrics, PageRank, breadth-first routes, recent trips, and a resilient live event stream through a typed FastAPI boundary. The browser never connects to Kafka or Neo4j and receives no service credentials.

The included stream is a **replay of public March 2022 NYC Taxi & Limousine Commission (TLC) Yellow Taxi Trip Record data**. It is not current passenger telemetry.

## Product preview

The screenshots below use deterministic E2E fixtures shaped like real API responses so loading, healthy, and graph-interaction states remain reproducible. The counts shown (1,530 trips and 42 zones) were independently measured from the public source parquet with `data_producer.load_trips`.

![GraphStream operations overview](docs/screenshots/graphstream.cy.ts/overview-desktop.png)

![GraphStream graph explorer](docs/screenshots/graphstream.cy.ts/graph-explorer-desktop.png)

<img src="docs/screenshots/graphstream.cy.ts/overview-mobile-390.png" alt="GraphStream operations overview at 390 pixels" width="390">

## Architecture

```mermaid
flowchart LR
  TLC[Public NYC TLC parquet] --> Producer[Python replay producer]
  Producer --> Topic[(Kafka topic)]
  Topic --> Connect[Kafka Connect\nNeo4j sink]
  Connect --> Neo4j[(Neo4j + GDS)]

  Topic --> Consumer[FastAPI managed consumer\ndistinct consumer group]
  Consumer --> Hub[WebSocket broadcast hub]
  Hub -->|/ws/trips| Angular[Angular application]

  Angular -->|typed /api REST| API[FastAPI]
  API --> Repository[Shared Neo4j repository]
  Repository --> Neo4j
```

One application-managed Kafka consumer feeds all connected WebSocket clients. Kafka Connect remains a separate consumer and continues to persist the same topic to Neo4j. REST calls use the shared Neo4j repository, parameterized Cypher, whitelisted sort/weight fields, and isolated per-request GDS projections with best-effort cleanup.

## Features

- **Operations overview:** actual Neo4j node/trip counts, fare and distance aggregates, independent API/Kafka/Neo4j health, ingestion state, rankings, and recent trips.
- **Graph explorer:** interactive SVG graph with pan, zoom, filtering, node selection, trip-volume/PageRank encoding, and an accessible table representation.
- **Route explorer:** validated zone selection, BFS through FastAPI/GDS, same-zone and no-path behavior, and highlighted route nodes/edges.
- **Live trips:** `/ws/trips` consumption, exponential reconnection (1–30 seconds), stable Kafka offset IDs for deduplication, pause/resume, client filters, a bounded 10,000-event buffer, and Angular CDK virtual scrolling.
- **Rankings:** weighted PageRank controls for `distance` or `fare`, validated iteration limits, filtering, sorting, a table, and a plain-language explanation.
- **Resilient UI:** explicit loading, empty, error, degraded, connecting, connected, reconnecting, and disconnected states.
- **Accessible responsive shell:** semantic headings/tables/labels, skip link, visible focus rings, keyboard-selectable graph nodes, ARIA live connection announcements, non-color status text, and verified 390px behavior.

## Technology choices

| Layer | Implementation |
| --- | --- |
| Frontend | Angular 21.2 (latest stable line compatible with the checked Node 22.22.0 runtime), standalone components/routes, Signals, NgRx Signal Store, RxJS, typed HttpClient, Angular CDK, SCSS, OnPush |
| API | FastAPI, Pydantic v2, Neo4j Python driver, confluent-kafka |
| Graph | Neo4j, Graph Data Science PageRank and BFS |
| Stream | Kafka, Zookeeper, Kafka Connect Neo4j sink, one FastAPI broadcast consumer |
| Runtime | Kubernetes/Minikube, multi-stage Angular/Nginx image, non-root FastAPI image |
| Tests | Pytest, Jest, Cypress, Angular ESLint |

Angular 22.1.4 was the newest published package during implementation, but it requires Node 22.22.3 or newer. This repository pins the newest compatible stable line, Angular 21.2.22, rather than requiring a machine-wide Node upgrade.

## Repository layout

```text
api/                         FastAPI app, models, repository, Kafka hub, tests
frontend/                    Angular application, Jest tests, Cypress E2E, Nginx image
k8s/graphstream.yaml         API ConfigMap, application Deployments, Services, probes
k8s/secrets.example.yaml     Placeholder-only Secret shapes (do not apply unchanged)
k8s/configure-connector.ps1  Runtime Kafka Connect configuration from Kubernetes Secret
data_producer.py             Filtered TLC replay producer
data_loader.py               Existing direct-to-Neo4j batch path
interface.py                 Backward-compatible PageRank/BFS facade over shared repository
*-setup.yaml                 Existing Kafka/Zookeeper/Connect infrastructure
neo4j-values.yaml            Secret-backed Neo4j Helm values with GDS
```

## Secure configuration

Tracked files contain placeholders only. Never commit `.env`, Kubernetes Secret values, tokens, or passwords.

```powershell
Copy-Item .env.example .env
# Edit .env locally and replace GRAPHSTREAM_NEO4J_PASSWORD.
```

Important boundaries:

- FastAPI reads `GRAPHSTREAM_*` environment variables; Angular uses same-origin `/api` and `/ws` URLs only.
- CORS is restricted by `GRAPHSTREAM_CORS_ORIGINS`; use a comma-separated allowlist.
- Neo4j passwords are injected through environment variables or Kubernetes Secrets.
- `neo4j-values.yaml` uses the official chart's `neo4j.passwordFromSecret` option.
- No Docker `ARG` carries a credential, and no credential is included in an image layer or Angular bundle.
- User-controlled Cypher values are parameters. Property names and sort expressions use strict server-side allowlists.

Earlier revisions contained a hard-coded classroom/demo Neo4j password and documented passing a GitHub token through a Docker build argument. Both patterns are removed. If a real GitHub token was ever used with the old build command, rotate/revoke it in GitHub because build arguments and image history are not safe secret channels.

## Local frontend and API development

### 1. Python environment

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

Populate `.env` with the local Neo4j password. Keep Kafka/Neo4j at the default forwarded ports or change the corresponding variables.

### 2. Start FastAPI

```powershell
uvicorn api.app.main:app --reload --host 127.0.0.1 --port 8000
```

Useful checks:

```powershell
Invoke-RestMethod http://localhost:8000/api/health
Invoke-RestMethod http://localhost:8000/api/stats
```

Health always reports API, Neo4j, and Kafka independently. A dependency can be degraded while the endpoint itself still returns a useful 200 response.

### 3. Start Angular

```powershell
Set-Location frontend
npm ci
npm start
```

Open `http://localhost:4200`. The development proxy forwards `/api` and `/ws` to FastAPI.

## Full Minikube workflow

Prerequisites: Minikube, `kubectl`, Helm 3, and enough resources for Kafka, Connect, Neo4j/GDS, the API, and frontend.

### WSL2 note

The repository can remain on Windows and be used from Ubuntu at `/mnt/d/old own/course-projects/dps_project`. Keep one WSL terminal open while the cluster is running; a one-shot `wsl.exe` command may allow the distribution and its Docker daemon to stop when the command exits. On machines where WSL exposes less than 8 GiB, the verified local cluster size is:

```bash
cd "/mnt/d/old own/course-projects/dps_project"
until docker info >/dev/null 2>&1; do sleep 1; done
minikube start --driver=docker --cpus=4 --memory=6144
```

All `kubectl`, Helm, and Minikube commands below can then be run in that Ubuntu terminal. Use `bash k8s/configure-connector.sh` instead of the PowerShell connector helper, and expose the app to Windows with:

```bash
kubectl port-forward --address=0.0.0.0 service/graphstream-frontend 8080:80
```

Open `http://localhost:8080` on Windows.

### 1. Start the cluster and create secrets

```powershell
minikube start --cpus=4 --memory=8192

$env:GRAPHSTREAM_NEO4J_PASSWORD = Read-Host "Local Neo4j password"
kubectl create secret generic graphstream-neo4j-auth `
  --from-literal=NEO4J_AUTH="neo4j/$env:GRAPHSTREAM_NEO4J_PASSWORD"
kubectl create secret generic graphstream-api-secrets `
  --from-literal=NEO4J_PASSWORD="$env:GRAPHSTREAM_NEO4J_PASSWORD"
```

Do not apply `k8s/secrets.example.yaml` unchanged; it documents key names only.

### 2. Deploy Kafka and Neo4j

```powershell
kubectl apply -f zookeeper-setup.yaml
kubectl apply -f kafka-setup.yaml

helm repo add neo4j https://helm.neo4j.com/neo4j
helm repo update
helm install my-neo4j neo4j/neo4j -f neo4j-values.yaml
kubectl apply -f neo4j-service.yaml

kubectl rollout status deployment/zookeeper-deployment --timeout=180s
kubectl rollout status deployment/kafka-deployment --timeout=180s
kubectl get pods
```

### 3. Deploy Kafka Connect and configure the sink

```powershell
kubectl apply -f kafka-neo4j-connector.yaml
kubectl rollout status deployment/kafka-neo4j-connector --timeout=240s
kubectl port-forward svc/kafka-neo4j-connector-service 8083:8083
```

In another terminal:

```powershell
.\k8s\configure-connector.ps1
Invoke-RestMethod http://localhost:8083/connectors/neo4j-sink/status
```

From WSL, use `bash k8s/configure-connector.sh` and `curl http://localhost:8083/connectors/neo4j-sink/status` instead.

The script resolves the Neo4j password from `graphstream-api-secrets` at runtime and posts it to Kafka Connect. It never writes the value to the repository.

### 4. Build and deploy the application images

Run these commands from the repository root:

```powershell
minikube image build -t graphstream-api:local -f api/Dockerfile .
minikube image build -t graphstream-frontend:local -f frontend/Dockerfile .
kubectl apply -f k8s/graphstream.yaml
kubectl rollout status deployment/graphstream-api --timeout=180s
kubectl rollout status deployment/graphstream-frontend --timeout=180s
minikube service graphstream-frontend --url
```

Open the printed URL. The frontend Nginx server proxies API and WebSocket traffic to the internal `graphstream-api` Service.

### 5. Replay the TLC stream

Download `yellow_tripdata_2022-03.parquet` from the [NYC TLC trip record data page](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page) and place it at the configured `GRAPHSTREAM_TAXI_DATA_PATH`.

```powershell
kubectl port-forward svc/kafka-service 9092:9092
$env:GRAPHSTREAM_KAFKA_BOOTSTRAP_SERVERS = "localhost:9092"
$env:GRAPHSTREAM_TAXI_DATA_PATH = "yellow_tripdata_2022-03.parquet"
python data_producer.py
```

The producer emits pickup/dropoff zone IDs, distance, fare, and original pickup/dropoff timestamps. Kafka Connect stores them as `TRIP` relationships while the separate `graphstream-live-api` consumer group broadcasts the same replay events to Angular.

For a short UI demonstration, set `GRAPHSTREAM_REPLAY_LIMIT=25` before running the producer. Replays are idempotent in Neo4j, so resending an identical TLC record updates the live WebSocket feed without duplicating the stored relationship.

### Batch-loader alternative

With Neo4j forwarded and `GRAPHSTREAM_NEO4J_PASSWORD` set:

```powershell
kubectl port-forward svc/neo4j-service 7474:7474 7687:7687
python data_loader.py
```

The original batch path remains supported and uses parameterized Cypher.

## API contract

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Independent API, Neo4j, and Kafka states |
| `GET /api/stats` | Actual graph counts/aggregates and ingestion state |
| `GET /api/zones` | Validated zone filter, sort, and limit with degree/volume metrics |
| `GET /api/rankings` | Isolated PageRank projection; `distance`/`fare` weight allowlist |
| `GET /api/routes` | Validated directed BFS with explicit missing/no-path results |
| `GET /api/trips` | Paginated recent trips with zone, fare, distance, and time filters |
| `WS /ws/trips` | Shared-consumer live replay broadcast |

FastAPI also exposes local OpenAPI documentation at `http://localhost:8000/docs`.

## Testing and verification

```powershell
# Backend unit tests; live integration is skipped unless explicitly enabled
.\.venv\Scripts\python.exe -m pytest --cov=api.app --cov-report=term-missing
.\.venv\Scripts\ruff.exe check api interface.py data_loader.py data_producer.py tester.py

# Opt-in live Neo4j/GDS integration
$env:GRAPHSTREAM_RUN_INTEGRATION = "1"
.\.venv\Scripts\python.exe -m pytest -m integration

# Existing live pipeline smoke check
.\.venv\Scripts\python.exe tester.py

# Frontend
Set-Location frontend
npm run lint
npm run test:unit
npm run build
npm run e2e       # requires npm start in another terminal
```

Container and Kubernetes checks:

```powershell
docker build -t graphstream-api:test -f api/Dockerfile .
docker build -t graphstream-frontend:test -f frontend/Dockerfile .
kubectl apply --dry-run=client --validate=false -f k8s/graphstream.yaml
kubectl apply --dry-run=client --validate=false -f kafka-setup.yaml
kubectl apply --dry-run=client --validate=false -f zookeeper-setup.yaml
kubectl apply --dry-run=client --validate=false -f kafka-neo4j-connector.yaml
```

The Cypress suite covers overview loading, graph keyboard selection, BFS routing/highlighting, live-stream connection/replay state, degraded infrastructure, and a 390px no-overflow assertion. Screenshot data is a test fixture, not a claim that local services were running during documentation capture.

## Dataset verification

The repository filter was executed against the official March 2022 Yellow Taxi parquet (55,682,369 bytes):

```text
Qualifying trips:       1,530
Unique Bronx zones:        42
Total filtered fare: $28,640.86
Pickup range: 2022-03-01 02:07:04 through 2022-03-31 23:50:24
```

The untrimmed mean distance is 42.4425 miles because source records include distance outliers; GraphStream reports the actual stored aggregate and does not hide or replace it with a marketing metric.

## Troubleshooting

- **Health shows Neo4j degraded:** verify `kubectl get pods`, the `neo4j-service` selector, the password Secrets, and port 7687. The API returns exception types, not credential-bearing driver messages.
- **Kafka degraded or live stream reconnecting:** verify the broker, `kafka-service:29092` inside Kubernetes, the `nyc_taxicab_data` topic, and API logs. The browser reconnects automatically up to a 30-second delay.
- **Trips appear live but not in Neo4j:** check `Invoke-RestMethod http://localhost:8083/connectors/neo4j-sink/status` and the Connect pod logs.
- **PageRank/BFS fails:** confirm the GDS plugin is installed and that `Location`/`TRIP` data exists. Projections use unique names and are cleaned in `finally` blocks.
- **CORS error during local development:** add only the exact frontend origin to `GRAPHSTREAM_CORS_ORIGINS` and restart FastAPI.
- **Parquet missing:** set `GRAPHSTREAM_TAXI_DATA_PATH` to the downloaded TLC file.
- **Minikube resource pressure:** inspect `kubectl top pods` and increase Minikube memory/CPU rather than removing requests/limits.

## Cleanup

```powershell
kubectl delete -f k8s/graphstream.yaml
kubectl delete -f kafka-neo4j-connector.yaml
kubectl delete -f kafka-setup.yaml
kubectl delete -f zookeeper-setup.yaml
kubectl delete -f neo4j-service.yaml
helm uninstall my-neo4j
minikube stop
$env:GRAPHSTREAM_NEO4J_PASSWORD = $null
```

`minikube delete` is intentionally omitted from normal cleanup because it destroys the cluster and persisted local data.
