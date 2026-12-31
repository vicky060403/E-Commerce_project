# Progress · 1 January 2027

## Current verification

Six local Locust users exercised search, categories, product details and guest cart changes through Nginx for 120 seconds. All 288 requests succeeded. Median latency was 22 ms and the 95th percentile was 36 ms. This workload excludes payment providers and production traffic volumes.

The local backend suite passed 34 tests with 93.18% statement coverage. Ruff, mypy, frontend lint, Vitest and the production frontend build passed. Eight Edge scenarios passed on both the host and Docker. Checks include the account directory permission boundary, hidden credential fields, pagination, session revocation, coupon removal, password recovery navigation, simulated checkout recovery and the 20-product catalogue.

The restore drill reproduced 39 tables, 14 orders, 14 payments, 11 refunds and 11 invoices in a disposable database with zero inventory reservation discrepancies. Local HTTPS and certificate rotation passed using temporary certificates. These checks cover a small development dataset. The offline staging check still reports missing or invalid application secrets, Razorpay test settings, SMTP, OCI storage, TLS hostname and trace collector.

The [previous GitHub Actions run](https://github.com/vicky060403/E-Commerce_project/actions/runs/52939982447) passed on b32066f. It predates these changes. Historical results below refer to earlier snapshots.

## Running locally

Morrow runs on Windows with Vite at 127.0.0.1 port 5173, Uvicorn on 8000 and Docker PostgreSQL 16 on 55432. The host API reads backend/.env. Redis uses port 16379, RabbitMQ 55672 and MinIO 59000. A host Celery solo worker and a single Beat process use the shared development database. Avoid a second scheduler against the same database. Nginx and a containerized API use port 8080 for the Compose smoke check. Sign in again when switching between the two stacks because signing keys and cookies can differ.

## Implemented

- Python 3.12.13 and locked uv project, React TypeScript storefront, original catalog art, axios client, shared notice state, account and operations panels.
- PostgreSQL migration 884c15dd6d0f, 37 tables and synthetic products, competing offers, development roles and coupon.
- Registration and verification, password recovery, rotating sessions, role grants, admin approval, scoped seller inventory, image uploads, search, guest merge, wishlist and backend price calculation.
- Versioned stock writes and locked checkout, reservation expiry, mock capture and retries, signed capture handler, test-only Razorpay adapter, refunds, shipment progression, returns, reviews, plain text invoices, notifications, settlement records and outbox delivery.
- Redis reference caches and counters, Celery and Beat, MinIO and configurable OCI endpoint, Nginx, Docker builds, GitHub checks, metrics, JSON logs and API instrumentation.
- Generated ERD, OpenAPI and Postman files, architecture diagrams, run instructions and an OCI staging checklist.

## Local evidence

- After an initial 502 during startup, Compose now waits for the database-backed API health check before starting Nginx. The storefront, repeated category reads and product feed returned HTTP 200 on port 8080. The host API health endpoint and Vite storefront also returned HTTP 200. The initial PostgreSQL run passed all six tests in 52.89 seconds with 64% coverage.

- Six integration tests passed on PostgreSQL, including a last-unit race, duplicate checkout, payment retries, cancellation, session replay, expiry, repeated outbox delivery, multi-vendor fulfillment, partial plus full refund, webhook signature and replay, authorization, product moderation and reset replay. Earlier coverage measurement was 64%.
- Ruff check and format, mypy, Alembic upgrade and schema comparison passed. uv sync --locked succeeded.
- Vitest passed one formatting test. Two Edge tests passed for guest checkout with simulated payment and invoice download, and mobile search. npm build and lint passed. Splitting account and operations code reduced the main bundle to about 399 kB.
- Docker built the web and API images. The MinIO binary was compiled in Docker from the pinned upstream release after registry access failed. An isolated Boto3 write/read/delete check returned WebP data. Worker logs confirmed delivery and expiry tasks through RabbitMQ.

## Follow-up verification

- Migration 002_returns applied and Alembic found no drift. It tracks returned quantities, restock decisions, provider refund IDs, failed mail deliveries and archived invoices. API and database reference files were regenerated.
- The customer account now exposes profile, password, sessions and address controls. Expanded order pages use one query per related table, include the timeline and support partial returns. Sellers can edit catalog metadata and see their own shipment lines. Admin inspection can reject requests or restock explicitly selected units once. Simulated settlement adjustments are audited and checked against net order proceeds.
- The worker now pages through reconciliation candidates, polls pending refunds and archives invoices on confirmation. Five failed mail attempts move a message to dead status. Trace output and SQL instrumentation can be enabled with TRACE_CONSOLE=1 for isolated diagnostics.
- The 30 December backend suite passed 10 tests in 56.17 seconds with 63% statement coverage across the expanded backend. Tests include simulated Razorpay transport, mail composition using a stub, production mock exclusion, session revocation, failed email quarantine, item inspection, repeated restock prevention and duplicate settlement prevention. Browser checkout and mobile search, Vitest, build, lint, Ruff and mypy passed.
- On the pre-migration fixture, pg_dump and pg_restore into a fresh database preserved 3 orders, 3 payments, 108 available units and zero reserved units. EXPLAIN ANALYZE on the latest orders query took 0.217 ms on the source and 0.115 ms after restore. A 25-second Locust run with four users made 40 catalog requests with zero failures, median 30 ms and approximate p95 220 ms. These tiny samples are smoke checks.
- Docker rebuilt the API and storefront. Grafana returned the provisioned Morrow marketplace dashboard. Prometheus returned the morrow alert group and a live outbox gauge of zero. No external notification channel was configured.

## Remaining release gates

1. Validate real Razorpay test callbacks, timeout recovery, refund settlement and delayed capture handling with authorized sandbox keys. Verify SMTP with a test mailbox. Confirm the OCI endpoint in an approved private staging environment. Credentials are excluded from Git. No public resources, real payments or customer mail were used.
2. Complete independent security and accounting review. The seller settlement workflow is a local simulation only. Post-payout returns still need a clawback policy. Dead events require manual review. Provider requests can fail during reconciliation and monitoring needs external escalation routing.
3. Run sustained mixed workloads, restore a current backup at realistic volume and test failover and recovery objectives. Run CI on the release revision. Test public TLS issuance and renewal after approval of domain and hosting. Confirm regional costs before OCI provisioning.
4. Continue moving smaller SQL-bearing handlers into feature repositories, improve UI error handling and accessibility and increase coverage for provider faults and worker restart scenarios. The original supplied brief ends mid-sentence after 'Ensure the mock'. The mock remains restricted to development and test.

## Final browser and worker checks

Four Playwright cases passed in 15.1 seconds on Edge, covering the seller editor, administrator dashboard, guest purchase with invoice and cancellation, and mobile search. The updated Celery worker responded to ping after the old worker shut down.

## 31 December 2026 ? Recovery and reliability

- Unified delayed capture handling for scheduled reconciliation, webhook and signed payment verification. Expired reservations release once. Cancelled and expired orders with a verified late charge enter REFUND_PENDING with one full refund request. Duplicate references are idempotent. A mismatched provider configuration now blocks existing orders.
- Isolated failed provider reads by record, removed network calls from the worker write transactions, checked refund identity, currency and value and mapped gateway timeouts to 504. A failed record is retried during the next scan. The system does not automatically resolve ambiguous remote order creation.
- Added a private SMTP integration test using a temporary CA, STARTTLS, authentication and a loopback inbox. Both account verification and reset completed through outbox delivery. The test exercises real SMTP locally. External delivery and domain configuration remain unverified.
- Restored a fresh archive of revision 002_returns into an isolated PostgreSQL database. Summaries matched across 39 public tables including Alembic metadata, 5 orders totalling INR 17,495, 5 payments, 5 refund rows, 2 invoices and 9 inventory entries. There were 108 units available, none reserved and no hold discrepancies. The script removed its temporary archive and copy.
- Ran eight simulated visitors against the local Docker storefront for two minutes. All 391 requests succeeded, including 32 guest cart writes and 32 clears. Median was 21 ms, p95 was 45 ms, and the slowest request took about 580 ms. Checkout and payments were excluded from this load profile.
- See [recovery procedures](RECOVERY.md) for repeatable checks. Next external verification requires an isolated Razorpay test account, an authorized SMTP mailbox, a GitHub destination and separate approval for any OCI or public deployment.

Final regression on 31 December passed 16 backend tests with 67% coverage, 4 Edge scenarios, 1 Vitest test, frontend build and lint, Ruff and mypy. The refreshed worker connected to RabbitMQ and completed scheduled tasks. No external payment, email or cloud deployment was performed.

## 31 December 2026 ? Five local release workstreams

1. Reviewed authentication and request handling. Enforced bearer parsing, JWT expiry, account and session matching, session expiration and consistent account-first locking. Redis errors now return a retryable 503. See [security review](SECURITY_REVIEW.md).
2. Expanded to 22 passing backend tests. The coverage gate measured 1,115 of 1,189 statements, or 93.78 percent. CI now enforces at least 85 percent. The new tracing configuration follows greenlet context switches, so the change from the earlier 67 percent reflects both more tests and better instrumentation.
3. Combined session validation into one query and batched order item and reservation inserts. Removed one reservation lookup per line. Eight concurrent retries of a three-line purchase yielded a single order, three items, one coupon usage and six reserved units. Cancellation released all holds. This is functional concurrency evidence, not a throughput benchmark.
4. Added retryable errors for key shopping routes, separate loading and empty states, keyboard navigation and reduced-motion styles. TypeScript build, Vitest, frontend lint, Ruff and mypy passed.
5. Added service readiness checks, persistent monitoring volumes, proxy headers and two additional Prometheus alerts. Validated the merged production configuration with placeholders. No host bindings remained for the database, cache or broker. The API root filesystem was read-only in the merged configuration. Promtool accepted six rules. The production overlay has not been deployed.

The Docker build and Nginx configuration check passed. All six Edge scenarios passed through port 8080 in 17.3 seconds, including recovery from a simulated catalog outage and mobile bag failure. RabbitMQ briefly disconnected during container replacement. Celery reconnected and resumed relay and expiration tasks. Prometheus reported its scrape target up and all six rules healthy and inactive. The Grafana API returned the Morrow marketplace dashboard. The GitHub workflow changes remain local.

## Release candidate verification

- The new operator controls support dead email retries without exposing message bodies, plus audited post-refund adjustment of simulated payouts. Operators choose the approved reversal amount. Actual disbursement and jurisdiction-specific accounting remain external review items.
- Added an optional OTLP HTTP exporter. A private receiver test verified actual trace payload delivery. A public collector and external alert routing remain unconfigured.
- Backend results reached 25 passing tests with 94.23 percent statement coverage. The offline staging preflight intentionally fails until the operator supplies private credentials and a domain.
- Initialized the authorized repository with a README-only main branch. The review branch contains the application and CI workflow. Remote acceptance must be checked against the exact pushed revision.

The local HTTPS drill passed with two independent temporary certificate chains on port 18443. Nginx accepted the renewed certificate after reload. The ephemeral proxy was removed. This exercise did not issue a public certificate.

GitHub review branch [review/morrow-release](https://github.com/vicky060403/E-Commerce_project/tree/review/morrow-release) was published separately from the README-only main branch. The first [workflow run](https://github.com/vicky060403/E-Commerce_project/actions/runs/52937336817) completed the application checks, Docker builds and artifact upload, then spent several minutes in setup-uv cleanup. Subsequent runs disable optional uv caching and use a 20-minute job timeout. Local verification also passed all six browser checks through Docker. Review the [latest Actions status](https://github.com/vicky060403/E-Commerce_project/actions) before merging.
