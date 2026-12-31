# Morrow

Sign in with the local administrator account and open Account > Registered users. Search by name or email, review roles and verification status, or change account status. Recent admin actions shows the audit trail. Discount coupons lets moderators create offers.

For password recovery on the Windows development site at port 5173, use Forgot password. In an interactive terminal in backend, run .\.venv\Scripts\python.exe -m app.local_reset and enter the development email. The helper and API must share the same private SECRET. A Docker API with a separate signing key cannot accept this token. Never share the token or redirect it into a log. Production sends recovery mail through the worker.

See [Razorpay test checkout](docs/RAZORPAY.md) to configure and verify the sandbox.

A multi-vendor marketplace for everyday goods. The development build uses PostgreSQL, original SVG artwork and simulated INR payments. See [verification and remaining work](docs/PROGRESS.md) before considering deployment.

## Try the running workspace

Open [the shop](http://127.0.0.1:5173) or [Swagger](http://127.0.0.1:8000/docs). Add headphones as a guest, sign in from the bag, enter HELLO10 once and choose a delivery address. Place the order and pay in test mode. Visit Account → Orders to download an invoice. Open another browser profile to advance a seller shipment.

| Local role | Email |
| --- | --- |
| Buyer | buyer@morrow.example.com |
| Studio Fern | fern@morrow.example.com |
| North Works | north@morrow.example.com |
| Super admin | admin@morrow.example.com |

The shared development password is `MorrowDemo42!`. Keep these fixtures on a disposable local database. To try moderation, submit a listing from a seller account and approve it from the admin account.

## Run from a fresh clone

Install Docker with Compose, uv and Node 24. Run commands in separate terminals. Use npm.cmd on Windows if PowerShell blocks the npm script.

```powershell
docker compose up -d --wait db redis rabbit
cd backend
uv python install 3.12
uv sync --locked
uv run alembic upgrade head
uv run python -m app.seed
uv run uvicorn app.main:app --reload --reload-dir app
```

```powershell
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

For host workers create `backend/.env` from [the host example](backend/.env.example) before starting the API. Set SECRET to a random development value to preserve guest cookies across restarts. The API can run with just PostgreSQL, but outstanding reservations need Beat and a worker for expiry. Use one Beat per database.

```powershell
cd backend
uv run celery -A app.workers worker --pool=solo -l INFO
# In another backend terminal
uv run celery -A app.workers beat -l INFO
```

For a container-only run, stop host workers first. `docker compose up --build -d` serves Nginx on [8080](http://127.0.0.1:8080). Add `--profile storage` before up for MinIO or `--profile monitoring` for Prometheus and Grafana. Compose reads the root .env independently. Do not reuse the local database for staging. `docker compose stop` retains the volumes.

## Check changes

```powershell
cd backend
uv run ruff check .
uv run ruff format --check .
uv run mypy app
uv run pytest --cov=app --cov-fail-under=85
uv run alembic check
uv run python -m scripts.export
uv run python -m scripts.schema
cd ../frontend
npm run lint
npm test
npm run build
npm run e2e
```

Pytest creates temporary PostgreSQL databases and requires CREATEDB on a local account. Playwright uses installed Edge on Windows and Chromium on Linux. Start the seeded API and Vite first. Browser tests create and cancel a simulated purchase. Use `uv run locust -f locustfile.py --host http://127.0.0.1:8000` only against an isolated local stack.

## Reference

- [Original brief](PROJECT_SPEC.md) and [plan](docs/IMPLEMENTATION_PLAN.md)
- [Design and estimates](docs/architecture/HLD.md), [transactions](docs/architecture/LLD.md), [schema](docs/database/ERD.md)
- [API and Postman](docs/api/API_REFERENCE.md), [dependency guide](docs/DEPENDENCIES.md), [decisions](docs/adr/001-modular-monolith.md)
- [Deployment checklist](infrastructure/oracle-cloud/README.md)

## Local operations

[Grafana dashboard](http://127.0.0.1:3000/d/morrow) and [Prometheus rules](http://127.0.0.1:9090/rules) are provisioned by the monitoring profile. The development Grafana login uses admin and the GRAFANA_PASSWORD value, default localgrafana. Alert rules cover API availability, failed delivery, outbox backlog and overdue stock reservations. Keep monitoring on loopback. See [recovery procedures](docs/RECOVERY.md) for the local inbox test, restore drill and mixed workload. [Progress](docs/PROGRESS.md) records measured results and release gates.

See the [local security review](docs/SECURITY_REVIEW.md) for session concurrency, staging controls and monitoring checks.

## Staging preflight

From backend, run `uv run python -m scripts.release_check` to check the presence of staging values in the process environment or a Git-ignored root .env.staging file. The check returns nonzero when settings are missing and does not contact any providers. It verifies configuration shape only. Keep credentials out of chat, images, Git and workflow logs.

With the local Docker web service already running and no existing TLS service, run `uv run python -m scripts.tls_drill` from backend to test a temporary HTTPS proxy on loopback port 18443. The drill rotates the private test CA and certificate and removes the temporary proxy afterwards. Public DNS and certificate issuance require a separate deployment.
