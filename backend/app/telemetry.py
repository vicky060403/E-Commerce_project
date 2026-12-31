import os

from opentelemetry import trace
from opentelemetry.instrumentation.sqlalchemy import SQLAlchemyInstrumentor
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor, ConsoleSpanExporter
from prometheus_client import Gauge

from app import db as d

pending = Gauge("morrow_pending_events", "Messages awaiting delivery")
dead = Gauge("morrow_dead_events", "Messages that exhausted delivery attempts")
overdue = Gauge("morrow_overdue_orders", "Unpaid orders past their hold time")


async def metrics():
    async with d.Session() as s:
        result = (
            await s.execute(
                d.text("""SELECT
    (SELECT count(*) FROM outbox_events WHERE status='pending'),
    (SELECT count(*) FROM outbox_events WHERE status='dead'),
    (SELECT count(*) FROM orders WHERE status='PENDING_PAYMENT' AND expires<now())""")
            )
        ).one()
        for gauge, value in zip((pending, dead, overdue), result, strict=True):
            gauge.set(value)


def setup():
    endpoint = os.getenv("OTEL_EXPORTER_OTLP_TRACES_ENDPOINT")
    if endpoint or os.getenv("TRACE_CONSOLE") == "1":
        from urllib.parse import urlsplit

        from opentelemetry.exporter.otlp.proto.http.trace_exporter import (
            OTLPSpanExporter,
        )
        from opentelemetry.sdk.resources import Resource

        if endpoint:
            parsed = urlsplit(endpoint)
            if parsed.scheme != "https" and not (
                parsed.scheme == "http"
                and parsed.hostname in ("127.0.0.1", "localhost", "collector")
            ):
                raise RuntimeError("Use HTTPS for remote trace collection")
        provider = TracerProvider(
            resource=Resource.create({"service.name": "morrow-api"})
        )
        provider.add_span_processor(
            BatchSpanProcessor(
                OTLPSpanExporter(endpoint=endpoint, timeout=4)
                if endpoint
                else ConsoleSpanExporter()
            )
        )
        trace.set_tracer_provider(provider)
        SQLAlchemyInstrumentor().instrument(engine=d.engine.sync_engine)
