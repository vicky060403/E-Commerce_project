import json
import time
import uuid

import structlog
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from prometheus_fastapi_instrumentator import Instrumentator
from redis.asyncio import Redis
from redis.exceptions import RedisError
from sqlalchemy.exc import DBAPIError, IntegrityError

from app import (
    auth,
    catalog,
    db,
    media,
    operations,
    orders,
    payments,
    returns,
    telemetry,
)

app = FastAPI(title="Morrow", version="1.0")
for module in (auth, returns, operations, catalog, orders, payments, media):
    app.include_router(module.api, prefix="/api/v1")
structlog.configure(processors=[structlog.processors.JSONRenderer()])
log = structlog.get_logger()
cache = (
    Redis.from_url(db.cfg.redis_url, socket_connect_timeout=2, socket_timeout=2)
    if db.cfg.redis_url
    else None
)
Instrumentator().instrument(app).expose(app)
telemetry.setup()
FastAPIInstrumentor.instrument_app(app)


@app.get("/health")
async def health():
    async with db.Session() as s:
        await s.execute(db.text("select 1"))
    return {"ok": True}


@app.middleware("http")
async def monitor(r: Request, call_next):
    rid = uuid.uuid4().hex
    try:
        response = await handle(r, call_next)
    except RedisError:
        response = JSONResponse(
            {"detail": "Service temporarily unavailable"},
            503,
            headers={"Retry-After": "5"},
        )
    response.headers["X-Request-ID"] = rid
    response.headers["X-Content-Type-Options"] = "nosniff"
    if "cache-control" not in response.headers:
        response.headers["Cache-Control"] = "no-store"
    log.info("http", path=r.url.path, status=response.status_code, request_id=rid)
    return response


async def handle(r, call_next):
    path = r.url.path
    if (
        r.method not in ("GET", "HEAD", "OPTIONS")
        and path != "/api/v1/payments/webhook"
        and r.headers.get("x-morrow") != "1"
    ):
        return JSONResponse({"detail": "Missing request header"}, 403)
    if path == "/health" and cache:
        await cache.ping()
    if path == "/metrics":
        await telemetry.metrics()
    if cache and path not in ("/health", "/metrics"):
        key = f"limit:{r.client.host if r.client else '-'}:{int(time.time() / 60)}:{'/auth/' in path}"
        pipe = cache.pipeline()
        pipe.incr(key)
        pipe.expire(key, 65)
        count, _ = await pipe.execute()
        if count > (30 if "/auth/" in path else 300):
            return JSONResponse({"detail": "Rate limit exceeded"}, 429)
    cacheable = path in ("/api/v1/categories", "/api/v1/brands") and r.method == "GET"
    cached = await cache.get(path) if cache and cacheable else None
    if cached:
        response = JSONResponse(json.loads(cached))
    else:
        response = await call_next(r)
        if (
            cache
            and path == "/api/v1/categories"
            and r.method == "POST"
            and response.status_code == 201
        ):
            await cache.delete(path)
        if cache and cacheable and response.status_code == 200:
            payload = b"".join([part async for part in response.body_iterator])
            await cache.setex(path, 120, payload)
            response = JSONResponse(json.loads(payload))
    return response


@app.exception_handler(RequestValidationError)
async def invalid(r, exc):
    return JSONResponse({"detail": str(exc.errors()[0]["msg"])}, 422)


@app.exception_handler(IntegrityError)
async def conflict(r, exc):
    return JSONResponse({"detail": "Duplicate or invalid value"}, 409)


@app.exception_handler(DBAPIError)
async def database_error(r, exc):
    if getattr(exc.orig, "sqlstate", "") in ("40P01", "40001"):
        return JSONResponse({"detail": "Retry transaction with same key"}, 409)
    return JSONResponse({"detail": "Database unavailable"}, 503)
