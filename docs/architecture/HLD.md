# System design

Buyers compare offers, reserve stock and pay. Sellers manage offers and their own shipments. Moderators admit products and sellers, approve refunds and view gross sales. The primary reliability requirement is preserving inventory and payment invariants under retries and concurrent checkouts. Availability targets and load figures below are planning assumptions.

```mermaid
flowchart LR
 Browser --> Nginx --> FastAPI
 Nginx --> React
 FastAPI --> PostgreSQL
 FastAPI --> Redis
 FastAPI --> RazorpayTest
 FastAPI --> Storage[MinIO or OCI]
 Beat --> RabbitMQ --> Celery
 Celery --> PostgreSQL
 Celery --> SMTP
 Prometheus --> FastAPI
 Grafana --> Prometheus
```

## Components

```mermaid
flowchart TD
 UI[Router and TanStack Query] --> REST
 REST --> Accounts
 REST --> Catalog
 REST --> Cart
 Cart --> Checkout
 Checkout --> Inventory
 Payments --> Inventory
 REST --> Payments
 Payments --> Gateway
 Checkout --> Outbox
 Payments --> Outbox
 Outbox --> Relay
```

PostgreSQL owns balances, reservations and the product index. Redis caches public reference lists for 120 seconds and tracks per-IP request counts. It never decides whether stock is available. Losing the cache loses counters and currently interrupts requests when Redis is configured. Add health-aware routing and decide per endpoint whether to fail closed before launch. Keep at least two API instances behind a reverse proxy when high availability is required. Share a signing secret and cap aggregate pool sizes below database limits.

## Capacity exercise

Assume 10,000 daily users, 40 calls each, 90% reads, 8-minute sessions and a 10× peak. This gives 400,000 calls/day, 4.63 average and 46.3 peak RPS, about 56 average and 560 peak sessions. At 3% conversion expect 300 orders/day. Assume 8 KiB/order including history and indexes for 856 MiB/year before WAL and backups. 20,000 SKUs × 4 photos × 250 KiB needs about 19 GiB. 10,000 cached values × 4 KiB × 2 for overhead needs 78 MiB. At 24 KiB/response peak API transfer is roughly 9.1 Mbit/s excluding assets. These numbers are hypothetical and require a load test.

Scale vertically first. Profile query plans, place static media behind a CDN and scale stateless API and worker processes horizontally. Use replicas for stale-tolerant reporting. Extract notification delivery first because it consumes committed outbox records. Search can consume a versioned catalog feed when PostgreSQL stops meeting measured latency targets. Keep checkout and stock together until an explicit reservation protocol can replace the database transaction.

## Event processing

```mermaid
flowchart LR
 Commit[Order and outbox commit] --> Pending
 Beat --> Relay
 Pending --> Relay --> RabbitMQ --> Worker
 Worker --> Lock[Lock event]
 Lock --> Sent{Already sent?}
 Sent -->|yes| Skip
 Sent -->|no| Notify[Insert notification or send email]
 Notify --> Mark[Mark sent]
```

A failed publish leaves the event pending. A repeated notification is skipped under the same row lock. External mail can be duplicated between SMTP acceptance and commit. Monitor pending age, queue depth, 5xx rate, low stock and expiry lag. Structured request logs include correlation IDs. Prometheus exposes API timings. FastAPI trace instrumentation needs an exporter for remote traces.

## Delivery pipeline

```mermaid
flowchart LR
 Push --> LockedInstall --> Lint --> PostgreSQLTests --> Browser --> DockerBuild --> Artifact
 Artifact -. manual approval .-> Staging
 Staging -. approval .-> OCI
```

No publish or cloud action runs in CI. Recovery objectives for a future staging installation are 15 minutes of data loss and four hours to restore. Use encrypted daily base backups with continuous WAL archiving, separate object versions and a second failure domain. Monthly, restore into an isolated network, replay to a target time, compare order/payment counts, sample invoices and verify stock before switching traffic. Pause outbound workers during restores and reconcile provider events first.
