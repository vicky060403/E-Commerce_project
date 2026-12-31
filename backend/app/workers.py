import asyncio
import os
import smtplib
import ssl
from email.message import EmailMessage

import httpx
import structlog
from celery import Celery
from fastapi import HTTPException
from sqlalchemy import select, update

from app import db as d
from app.auth import now
from app.orders import finish, record
from app.payments import archive, capture, gateway, matches, payment
from app.returns import complete

app = Celery("morrow", broker=d.cfg.broker_url)
app.conf.update(
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    beat_schedule={
        "expire": {"task": "expire", "schedule": 20.0},
        "relay": {"task": "relay", "schedule": 5.0},
        "reconcile": {"task": "reconcile", "schedule": 60.0},
    },
)


def run(work, *args):
    async def execute():
        try:
            await work(*args)
        finally:
            await d.engine.dispose()

    asyncio.run(execute())


async def expire_batch():
    async with d.Session.begin() as s:
        ids = list(
            await s.scalars(
                select(d.orders.c.id)
                .where(
                    d.orders.c.status == "PENDING_PAYMENT", d.orders.c.expires <= now()
                )
                .limit(100)
            )
        )
    for id in ids:
        async with d.Session.begin() as s:
            o = await d.lookup(s, d.orders, id, True)
            if o.status == "PENDING_PAYMENT":
                await finish(s, o, "EXPIRED")


@app.task(name="expire")
def expire():
    run(expire_batch)


def email(to, kind, token):
    msg = EmailMessage()
    msg["From"] = os.environ["MAIL_FROM"]
    msg["To"] = to
    msg["Subject"] = "Morrow · " + kind
    msg.set_content(
        "Open your Morrow account and enter this "
        + kind
        + " token within 30 minutes.\n"
        + token
    )
    with smtplib.SMTP(
        os.environ["SMTP_HOST"], int(os.getenv("SMTP_PORT", "587")), timeout=10
    ) as smtp:
        smtp.starttls(context=ssl.create_default_context())
        smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        smtp.send_message(msg)


async def dispatch(id):
    async with d.Session.begin() as s:
        event = await d.lookup(s, d.events, id, True)
        if not event or event.status != "pending":
            return
        if event.message.startswith("email|"):
            u = await d.lookup(s, d.users, event.user)
            try:
                await asyncio.to_thread(email, u.email, *event.message.split("|")[1:])
            except (OSError, KeyError, smtplib.SMTPException):
                failures = event.failures + 1
                await s.execute(
                    update(d.events)
                    .filter_by(id=id)
                    .values(
                        failures=failures, status="dead" if failures >= 5 else "pending"
                    )
                )
                return
        else:
            if event.message.endswith("CONFIRMED"):
                oid = int(event.message.split("#")[1].split()[0])
                await archive(
                    s, await d.lookup(s, d.orders, oid), await payment(s, oid)
                )
            await d.add(s, d.notes, user=event.user, message=event.message)
        await s.execute(
            update(d.events).filter_by(id=id).values(status="sent", message="delivered")
        )


@app.task(name="deliver")
def deliver(id):
    run(dispatch, id)


async def publish():
    async with d.Session.begin() as s:
        for id in await s.scalars(
            select(d.events.c.id)
            .filter_by(status="pending")
            .order_by(d.events.c.id)
            .limit(200)
        ):
            deliver.delay(id)


@app.task(name="relay")
def relay():
    run(publish)


async def pages(table, condition):
    cursor = 0
    while True:
        async with d.Session() as s:
            ids = list(
                await s.scalars(
                    select(table.c.id)
                    .where(condition, table.c.id > cursor)
                    .order_by(table.c.id)
                    .limit(100)
                )
            )
        if not ids:
            return
        for cursor in ids:
            yield cursor


log = structlog.get_logger()


async def reconcile_refund(rid):
    async with d.Session() as s:
        r = await d.lookup(s, d.refunds, rid)
        if not r or r.status != "pending" or not r.provider_id:
            return
    result = await gateway("GET", f"refunds/{r.provider_id}")
    async with d.Session.begin() as s:
        r = await d.lookup(s, d.refunds, rid, True)
        if r.status != "pending":
            return
        p = await d.lookup(s, d.payments, r.payment)
        if (
            result["id"] != r.provider_id
            or result["payment_id"] != p.reference
            or result["amount"] != int(r.amount * 100)
            or result["currency"] != "INR"
        ):
            raise ValueError("Refund mismatch")
        if result["status"] == "pending":
            return
        if result["status"] not in ("processed", "failed"):
            raise ValueError("Refund status")
        o = await d.lookup(s, d.orders, p.order_id, True)
        await s.execute(
            update(d.refunds).filter_by(id=rid).values(status=result["status"])
        )
        if result["status"] == "processed":
            await complete(s, o, p, r)
        else:
            await record(s, o.id, o.user, "REFUND_FAILED")


async def reconcile_payment(pid):
    async with d.Session() as s:
        p = await d.lookup(s, d.payments, pid)
        if not p or p.status not in ("pending", "failed", "closed"):
            return
    result = await gateway("GET", f"orders/{p.gateway}/payments")
    for item in result["items"]:
        if item["status"] != "captured":
            continue
        async with d.Session.begin() as s:
            o = await d.lookup(s, d.orders, p.order_id, True)
            current = await payment(s, o.id)
            matches(o, current, item)
            await capture(s, o, current, item["id"])


async def reconcile_batch():
    if not d.cfg.razor_key:
        return
    for table, condition, handler in (
        (d.refunds, d.refunds.c.status == "pending", reconcile_refund),
        (
            d.payments,
            d.payments.c.status.in_(["failed", "pending", "closed"])
            & d.payments.c.gateway.startswith("order_"),
            reconcile_payment,
        ),
    ):
        async for key in pages(table, condition):
            try:
                await handler(key)
            except (
                HTTPException,
                httpx.RequestError,
                ValueError,
                KeyError,
                TypeError,
            ) as exc:
                log.warning(
                    "reconciliation_deferred",
                    table=table.name,
                    row_id=key,
                    error=type(exc).__name__,
                )


@app.task(name="reconcile")
def reconcile():
    run(reconcile_batch)
