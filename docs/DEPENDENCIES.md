# Dependency map

| Package | Use |
| --- | --- |
| FastAPI, Uvicorn standard | HTTP routing, ASGI server and reload |
| SQLAlchemy asyncio, asyncpg, Alembic | Async transactions, PostgreSQL driver, versioned DDL |
| Pydantic, pydantic-settings, email-validator | Request models, environment settings, validated email |
| PyJWT, pwdlib with Argon2 | Token signing and password hashes |
| python-multipart, Pillow | File parsing and image re-encoding |
| HTTPX | Test ASGI transport and gateway REST client |
| Razorpay | Installed SDK for compatibility checks. Runtime adapter uses HTTPX |
| Redis, Celery | Reference caching and counters, jobs via RabbitMQ and Beat |
| Boto3 | Explicit S3-compatible endpoints for MinIO and OCI |
| Tenacity | Available for future bounded retry policies |
| structlog, prometheus-fastapi-instrumentator | JSON events and scrape endpoint |
| OpenTelemetry API, SDK, FastAPI and SQLAlchemy instrumentation | Request tracing hooks, SQL tracing and exporter configuration available for staging |
| pytest, pytest-asyncio, pytest-cov | Integration runners, event loops and statement coverage |
| aiosmtpd, trustme | Private SMTP test server, temporary TLS certificate and test trust root |
| Factory Boy, Testcontainers | Optional fixture and Docker test utilities. Current tests use seeded databases |
| Locust | Local catalog workload |
| Ruff, mypy, pre-commit | Formatting, lint, type analysis and hooks |
| React, React DOM, React Router | Component rendering and route navigation |
| TypeScript, Vite, React plugin, type declarations | Static checks, development server, bundling |
| Tailwind and its Vite plugin, Lucide | Utility styling and icons |
| Axios, TanStack Query | Transport, refresh handling and server cache |
| Redux Toolkit, React Redux | Global notice state |
| React Hook Form, Zod, hookform resolvers | Login and registration validation |
| Oxlint, Prettier | Frontend lint and formatting |
| Vitest, Playwright | Client unit and browser tests |

The OTLP HTTP exporter ships span batches when OTEL_EXPORTER_OTLP_TRACES_ENDPOINT is explicitly configured. The loopback test uses a temporary receiver and no external collector.
