"""Audited operator actions for failed deliveries and simulated payouts."""

from decimal import Decimal

from fastapi import APIRouter
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update

from app import db as d
from app.auth import DB, UID, allowed, check, decode, digest

api = APIRouter()


@api.get("/admin/deliveries")
async def deliveries(s: DB, uid: UID):
    check(await allowed(s, uid, "moderate"))
    e = d.events.c
    return await d.rows(
        s,
        select(e.id, e.created, e.failures)
        .where(e.status == "dead")
        .order_by(e.id)
        .limit(100),
    )


@api.post("/admin/deliveries/{id}/retry")
async def retry(id: int, s: DB, uid: UID):
    check(await allowed(s, uid, "moderate"))
    e = await d.lookup(s, d.events, id, True)
    check(e and e.status == "dead", "Delivery already handled", 409)
    check(e.message.startswith("email|"), "Unsupported delivery", 422)
    _, kind, token = e.message.split("|", 2)
    user = await d.lookup(s, d.users, e.user)
    from fastapi import HTTPException

    try:
        claims = decode(token, kind)
        valid = (
            user.active
            and claims["uid"] == user.id
            and claims["version"] == digest(user.password)
            and (kind == "reset" or (kind == "verify" and not user.verified))
        )
    except HTTPException:
        valid = False
    state = "pending" if valid else "expired"
    await s.execute(
        update(d.events)
        .filter_by(id=id)
        .values(status=state, failures=0, message=e.message if valid else "expired")
    )
    await d.add(s, d.audit, user=uid, action=f"delivery/{id}/{state}")
    return {"status": state}


class Adjustment(BaseModel):
    amount: Decimal = Field(ge=0, decimal_places=2, max_digits=14)
    reason: str = Field(min_length=3, max_length=200)


@api.post("/admin/settlements/{id}/recover")
async def recover(id: int, body: Adjustment, s: DB, uid: UID):
    check(d.local and await allowed(s, uid, "accounts"))
    row = await d.lookup(s, d.settlements, id)
    check(row, "Unknown settlement", 404)
    o = await d.lookup(s, d.orders, row.order_id, True)
    row = await d.lookup(s, d.settlements, id, True)
    check(
        row.status == "recovery_review" and o.status in ("DELIVERED", "REFUNDED"),
        "No outstanding review",
        409,
    )
    check(body.amount <= row.amount, "Exceeds simulated payout", 422)
    refunded = await s.scalar(
        select(func.sum(d.refunds.c.amount)).where(
            d.refunds.c.payment == d.payments.c.id,
            d.payments.c.order_id == o.id,
            d.refunds.c.status == "processed",
        )
    )
    other = await s.scalar(
        select(func.sum(d.settlements.c.amount)).where(
            d.settlements.c.order_id == o.id,
            d.settlements.c.id != id,
            d.settlements.c.status == "simulated",
        )
    )
    net = row.amount - body.amount
    check(net + (other or 0) <= o.total - (refunded or 0), "Net proceeds exceeded", 409)
    await s.execute(
        update(d.settlements).filter_by(id=id).values(amount=net, status="simulated")
    )
    await d.add(
        s, d.audit, user=uid, action=f"recovery/{id}/{row.amount}/{net}/{body.reason}"
    )
    return {"status": "simulated", "amount": net}
