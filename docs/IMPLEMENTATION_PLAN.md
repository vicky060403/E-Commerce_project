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

See [progress](PROGRESS.md) for specific gaps and follow-up tests.
