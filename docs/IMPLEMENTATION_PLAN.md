# Implementation sequence

| Stage | Acceptance evidence | State |
| --- | --- | --- |
| Workspace and dependency locks | uv sync --locked and frontend build | Local pass |
| Relational schema | Fresh Alembic upgrades in disposable PostgreSQL databases and drift check | Local pass |
| Accounts, catalog and stock | Session replay, authorization, moderation, expiry and last-unit contention tests | Local pass |
| Buyer journey | Headless Edge checkout, mock payment, invoice, cancellation and mobile search | Local pass |
| Infrastructure | Docker builds, broker tasks, local storage round trip and Nginx readiness | Local pass |
| Provider and fulfillment acceptance | Signed callbacks, failed payment retries, delayed capture, refunds, returns and inventory restoration | Local tests passed. External Razorpay and independent review pending |
| Staging | Load, backup restore, TLS, observability, rollout and rollback checks | Local drills only. Staging configuration and deployment authorization pending |

## January 2 acceptance scope

The requested release uses the development payment simulator. Real gateway credentials, external mail, cloud services and public deployment are deferred. The local simulator must remain unavailable outside development and test.

| Phase | Evidence and acceptance boundary |
| --- | --- |
| 1. Workspace | Locked dependencies, clean checkout build, frontend unit tests, Ruff and mypy. |
| 2. Database | PostgreSQL upgrades through 004_addresses. Existing plain addresses are preserved and the order stores a checkout snapshot. Alembic reported no pending schema changes. |
| 3. Accounts, catalog and inventory | Address ownership tests, purchase-only reviews, session replay checks, seller access controls, concurrent stock tests and nested category filtering. Admins can create child categories and sellers can assign them to products. |
| 4. Shopping | The fresh database browser run covered 14 scenarios including mobile navigation, browsing history, cart selection, discounts, checkout, invoice download and cancellation. The latest Linux browser results are recorded in Actions. |
| 5. Infrastructure | Compose builds API and web in CI. Local PostgreSQL, Redis, RabbitMQ, MinIO, Prometheus and Grafana are development dependencies. |
| 6. Payment and fulfillment | Fixtures cover test order creation, signed verification, duplicate events, late capture, refund polling and stock recovery. Simulated seller settlements remain subject to manual review after a payout reversal. |
| 7. Release validation | Use the [branch checks](https://github.com/vicky060403/E-Commerce_project/actions?query=branch%3Areview%2Fphase-acceptance) for the exact revision. Local acceptance requires a successful workflow. Production acceptance still requires external callback and delivery tests, a private deploy, recovery at intended volume and independent review. |

For historical runs see [progress](PROGRESS.md). For provider setup see [Razorpay](RAZORPAY.md) and [recovery procedures](RECOVERY.md).
