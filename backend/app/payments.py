import hashlib
import hmac
import json
from decimal import Decimal
from typing import Protocol

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert

from app import db as d
from app import returns
from app.auth import DB, UID, allowed, check, now
from app.orders import finish, mine, record

api = APIRouter()


def minor(o):
    return int(o.total * 100)


class Provider(Protocol):
    async def create(self, o) -> str: ...
    async def verify(self, o, p, body) -> str: ...
    async def refund(self, p, r) -> tuple[str, str]: ...


class Mock:
    async def create(self, o):
        return f"mock_{o.id}"

    async def verify(self, o, p, body):
        return "failed" if body.fail else f"sim_{o.id}"

    async def refund(self, p, r):
        return "processed", f"sim_refund_{r.id}"


async def gateway(method, path, **kwargs):
    async with httpx.AsyncClient(
        auth=(d.cfg.razor_key, d.cfg.razor_secret), timeout=8
    ) as client:
        try:
            response = await client.request(
                method, "https://api.razorpay.com/v1/" + path, **kwargs
            )
            check(response.is_success, "Gateway unavailable", 502)
            payload = response.json()
            check(isinstance(payload, dict), "Malformed gateway reply", 502)
            return payload
        except httpx.TimeoutException as exc:
            raise HTTPException(504, "Gateway timed out") from exc
        except (httpx.RequestError, ValueError) as exc:
            raise HTTPException(502, "Gateway unavailable") from exc


def signature(secret, data, value):
    check(
        secret
        and value.isascii()
        and hmac.compare_digest(
            hmac.new(secret.encode(), data, hashlib.sha256).hexdigest(), value
        ),
        "Invalid signature",
        400,
    )


def matches(o, p, item):
    check(
        isinstance(item, dict)
        and isinstance(item.get("id"), str)
        and item["id"].startswith("pay_")
        and item.get("order_id") == p.gateway
        and item.get("currency") == "INR"
        and type(item.get("amount")) is int
        and item["amount"] == minor(o)
        and item.get("status") == "captured",
        "Capture mismatch",
        409,
    )


class Razor:
    async def create(self, o):
        result = await gateway(
            "POST",
            "orders",
            json={"receipt": str(o.id), "amount": minor(o), "currency": "INR"},
        )
        check(
            isinstance(result.get("id"), str)
            and result["id"].startswith("order_")
            and result.get("receipt") == str(o.id)
            and result.get("currency") == "INR"
            and result.get("amount") == minor(o),
            "Invalid gateway order",
            502,
        )
        return result["id"]

    async def verify(self, o, p, body):
        signature(
            d.cfg.razor_secret, f"{p.gateway}|{body.reference}".encode(), body.signature
        )
        item = await gateway("GET", "payments/" + body.reference)
        matches(o, p, item)
        check(item["id"] == body.reference, "Payment reference mismatch", 409)
        return item["id"]

    async def refund(self, p, r):
        result = await gateway(
            "POST",
            f"payments/{p.reference}/refund",
            json={"amount": int(r.amount * 100)},
            headers={"X-Refund-Idempotency": f"morrow-refund-{r.id:012}"},
        )
        check(
            isinstance(result.get("id"), str)
            and result["id"].startswith("rfnd_")
            and result.get("payment_id") == p.reference
            and result.get("amount") == int(r.amount * 100)
            and result.get("currency") == "INR"
            and result.get("status") in ("pending", "processed", "failed"),
            "Invalid gateway refund",
            502,
        )
        return result["status"], result["id"]


def provider(gateway_id: str | None = None) -> Provider:
    if d.cfg.razor_key and d.cfg.razor_secret:
        check(
            not gateway_id or gateway_id.startswith("order_"),
            "Different payment provider",
            409,
        )
        return Razor()
    check(d.local and not d.cfg.razor_key, "Payments disabled", 503)
    check(
        not gateway_id or gateway_id.startswith("mock_"),
        "Different payment provider",
        409,
    )
    return Mock()


async def payment(s, id):
    return await d.one(s, select(d.payments).filter_by(order_id=id))


@api.post("/payments/{id}/start")
async def start(id: int, s: DB, uid: UID):
    o = await mine(s, id, uid)
    check(
        o.status == "PENDING_PAYMENT" and o.expires > now(), "Reservation expired", 409
    )
    p = await payment(s, id)
    adapter = provider(p.gateway)
    ref = p.gateway or await adapter.create(o)
    await s.execute(update(d.payments).filter_by(id=p.id).values(gateway=ref))
    return dict(key=d.cfg.razor_key, order_id=ref, amount=minor(o), currency="INR")


class Proof(BaseModel):
    reference: str = Field("", pattern="^[a-zA-Z0-9_]*$")
    signature: str = ""
    fail: bool = False


async def capture(s, o, p, ref):
    if p.status in ("paid", "late_capture"):
        check(p.reference == ref, "Payment conflict", 409)
        return {"status": p.status}
    if (
        ref != "failed"
        and p.gateway
        and p.gateway.startswith("order_")
        and (p.status == "closed" or o.expires <= now())
    ):
        if o.status == "PENDING_PAYMENT":
            await finish(s, o, "EXPIRED")
        else:
            check(p.status == "closed", "Unexpected payment state", 409)
        await s.execute(
            update(d.payments)
            .filter_by(id=p.id)
            .values(status="late_capture", reference=ref)
        )
        await d.add(s, d.attempts, payment=p.id, status="late_capture", reference=ref)
        await d.add(s, d.refunds, payment=p.id, amount=o.total)
        await record(s, o.id, o.user, "REFUND_PENDING")
        return {"status": "late_capture"}
    result = "failed" if ref == "failed" else "paid"
    await d.add(s, d.attempts, payment=p.id, status=result, reference=ref)
    if result == "paid":
        await finish(s, o, "CONFIRMED")
        await s.execute(
            update(d.payments).filter_by(id=p.id).values(status=result, reference=ref)
        )
    else:
        await s.execute(update(d.payments).filter_by(id=p.id).values(status=result))
    return {"status": result}


@api.post("/payments/{id}/verify")
async def verify(id: int, body: Proof, s: DB, uid: UID):
    o = await mine(s, id, uid)
    p = await payment(s, id)
    check(
        p.gateway
        and (
            p.status in ("paid", "pending", "failed")
            or (
                p.status in ("closed", "late_capture")
                and p.gateway.startswith("order_")
            )
        ),
        "Payment unavailable",
        409,
    )
    return await capture(s, o, p, await provider(p.gateway).verify(o, p, body))


@api.get("/payments/{id}")
async def activity(id: int, s: DB, uid: UID):
    await mine(s, id, uid, False)
    p = await payment(s, id)
    return dict(
        p,
        attempts=await d.rows(
            s, select(d.attempts).filter_by(payment=p.id).order_by(d.attempts.c.id)
        ),
        refunds=await d.rows(
            s, select(d.refunds).filter_by(payment=p.id).order_by(d.refunds.c.id)
        ),
    )


@api.post("/payments/webhook")
async def webhook(r: Request, s: DB):
    raw = await r.body()
    check(d.cfg.razor_key)
    signature(d.cfg.webhook_secret, raw, r.headers.get("x-razorpay-signature", ""))
    try:
        event = json.loads(raw)
    except (ValueError, UnicodeError) as exc:
        raise HTTPException(400, "Invalid webhook JSON") from exc
    check(
        isinstance(event, dict) and isinstance(event.get("event"), str),
        "Invalid webhook",
        400,
    )
    if event["event"] in ("payment.failed", "payment.captured"):
        try:
            item = event["payload"]["payment"]["entity"]
        except (KeyError, TypeError) as exc:
            raise HTTPException(400, "Missing payment entity") from exc
        check(
            isinstance(item, dict)
            and all(
                isinstance(item.get(k), str) and item[k] for k in ("order_id", "id")
            )
            and item.get("status") == event["event"].split(".")[1]
            and item.get("currency") == "INR"
            and type(item.get("amount")) is int,
            "Invalid payment entity",
            400,
        )
    if not await s.scalar(
        insert(d.webhooks)
        .values(event=hashlib.sha256(raw).hexdigest(), kind=event["event"])
        .on_conflict_do_nothing()
        .returning(d.webhooks.c.id)
    ):
        return {"duplicate": True}
    if event["event"] == "payment.failed":
        p = await d.one(s, select(d.payments).filter_by(gateway=item["order_id"]))
        check(p and p.gateway, "Unknown order", 404)
        o = await d.lookup(s, d.orders, p.order_id, True)
        p = await payment(s, o.id)
        check(item["amount"] == minor(o), "Payment amount mismatch", 409)
        if await s.scalar(
            select(d.attempts.c.id).filter_by(
                payment=p.id, reference=item["id"], status="failed"
            )
        ):
            return {"duplicate": True}
        if o.status == "PENDING_PAYMENT" and p.status != "paid":
            await d.add(
                s, d.attempts, payment=p.id, status="failed", reference=item["id"]
            )
            await s.execute(
                update(d.payments).filter_by(id=p.id).values(status="failed")
            )
        return {"received": True}
    if event["event"] == "payment.captured":
        p = await d.one(s, select(d.payments).filter_by(gateway=item["order_id"]))
        check(p and p.gateway, "Unknown order", 404)
        o = await d.lookup(s, d.orders, p.order_id, True)
        matches(o, p, item)
        return await capture(s, o, await payment(s, o.id), item["id"])
    return {"ignored": True}


@api.post("/refunds/{id}")
async def request_refund(
    id: int,
    s: DB,
    uid: UID,
    amount: Decimal,
    item: int | None = None,
    units: int | None = None,
):
    o = await mine(s, id, uid)
    check(
        o.status == "DELIVERED"
        and 0 < amount <= o.total
        and amount == amount.quantize(Decimal(".01")),
        "Invalid return",
        409,
    )
    p = await payment(s, id)
    await returns.validate_item(s, o, item, units, amount)
    used = await s.scalar(
        select(func.sum(d.refunds.c.amount))
        .filter_by(payment=p.id)
        .where(d.refunds.c.status.not_in(["rejected", "failed"]))
    )
    check((used or 0) + amount <= o.total, "Refund exceeds payment", 409)
    await record(s, id, uid, "RETURN_REQUESTED")
    return {
        "id": await d.add(
            s, d.refunds, payment=p.id, amount=amount, item=item, units=units
        )
    }


@api.get("/refunds")
async def refund_queue(s: DB, uid: UID):
    check(await allowed(s, uid, "moderate"))
    return await d.rows(
        s,
        select(d.refunds, d.payments.c.order_id).where(
            d.refunds.c.payment == d.payments.c.id, d.refunds.c.status == "requested"
        ),
    )


@api.patch("/refunds/{id}")
async def approve(id: int, s: DB, uid: UID, accept: bool = True, restock: bool = False):
    return await returns.process(s, id, uid, provider, accept, restock)


async def archive(s, o, p):
    existing = await s.scalar(select(d.invoices.c.content).filter_by(order_id=o.id))
    if existing:
        return existing
    id = o.id
    lines = [f"Morrow · Invoice #{id}", o.address, p.reference]
    for x in await d.rows(s, select(d.items).filter_by(order_id=id)):
        lines.append(f"{x.store} | {x.title} | {x.qty} x INR {x.price}")
    lines.extend(f"{k} INR {v}" for k, v in o.breakdown.items())
    content = chr(10).join(lines)
    await s.execute(
        insert(d.invoices).values(order_id=id, content=content).on_conflict_do_nothing()
    )
    return content


@api.get("/orders/{id}/invoice")
async def invoice(id: int, s: DB, uid: UID):
    o = await mine(s, id, uid, False)
    p = await payment(s, id)
    check(p.status == "paid", "Unpaid", 409)
    return Response(
        await archive(s, o, p),
        media_type="text/plain",
        headers={"Content-Disposition": f"attachment; filename=invoice-{id}.txt"},
    )
