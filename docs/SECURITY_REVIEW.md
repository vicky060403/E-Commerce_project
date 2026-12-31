# Local release review · 31 December 2026

Scope covers changes in this workspace and tests on disposable PostgreSQL databases. This is an engineering review. Independent review and environment-specific validation remain open.

## Identity and sessions

Access requests require a Bearer scheme and a signed JWT containing expiry and token kind. A single joined query checks active account, matching token owner, session status and session expiry. Refresh, logout and individual revocation lock the account before updating token rows. Login rechecks the current account state and password hash after password verification to avoid issuing a session from stale credentials.

The simultaneous refresh test submits four copies of the same cookie, expects exactly one grant and verifies the family is invalid after replay. The logout test permits a 401 if another request already invalidated the supplied bearer token. If logout succeeds, tokens issued by a competing refresh must fail. Requests already in progress when an account is disabled may still complete.

## Request and infrastructure boundaries

Mutation requests require the custom header except for signed payment callbacks. Browser access is same origin. Keep the frontend and API behind the same trusted proxy. The Nginx configuration overwrites client forwarding headers. Restrict direct API access to trusted services. The host TLS proxy must establish client identity before enabling IP-based policies behind multiple proxies.

The API adds a server-generated request ID, no-sniff and no-store defaults. Public assets with explicit caching retain their policy. A configured Redis outage produces 503 with Retry-After, and the readiness probe tests Redis and PostgreSQL. Limits operate per client IP in fixed windows. Distributed abuse and shared-IP fairness remain operational concerns.

The production overlay removes database, Redis and RabbitMQ host bindings, runs the API with a read-only root filesystem and writable temporary directory, drops API and worker capabilities, and disables anonymous Grafana access. A separate Grafana password is required. Keep the secret store, volumes, host networking and database roles isolated from development. Validate on the target architecture before rollout.

## Operational checks

The CI command enforces 85 percent backend statement coverage. Coverage runs with thread and greenlet concurrency so database continuations are counted. The earlier default tracing results cannot be compared directly. No application modules were omitted from the measurement.

Run the browser suite with TEST_DOCKER=1 for the Nginx endpoint on port 8080. Without this variable it uses the Vite endpoint. The suite creates and cancels a simulated order and signs out the synthetic seller and admin accounts. Use a dedicated development dataset.

Prometheus checks API availability, error count, latency, outbox backlog, overdue orders and exhausted delivery retries. Investigate errors against request IDs. For overdue orders, verify Beat and worker liveness before replaying tasks. Preserve pending records until reconciled. Alert delivery outside Prometheus requires a separately approved destination.
