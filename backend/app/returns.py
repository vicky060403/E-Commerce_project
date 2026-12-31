"""Return inspection and settlement accounting. Caller owns the transaction."""

from decimal import Decimal
from types import SimpleNamespace

from fastapi import APIRouter
from sqlalchemy import func, select, update

from app import db as d
from app.auth import DB, UID, allowed, check
from app.orders import record, stock

api = APIRouter()


async def validate_item(s, o, item, units, amount):
    if item is None:
        check(units is None, "Missing item", 422)
        return
    line = await d.lookup(s, d.items, item)
    check(
        line and line.order_id == o.id and units and 0 < units <= line.qty,
        "Invalid item or quantity",
        422,
    )
    used = await s.scalar(
        select(func.sum(d.refunds.c.units)).where(
            d.refunds.c.item == item, d.refunds.c.status.not_in(["rejected", "failed"])
        )
    )
    check((used or 0) + units <= line.qty, "Units already returned", 409)
    check(amount <= line.price * units, "Amount exceeds item value", 422)


async def complete(s, o, p, r):
    if r.item and r.restock:
        line = await d.lookup(s, d.items, r.item)
        await stock(
            s, SimpleNamespace(listing=line.listing, qty=r.units), o.id, "restore"
        )
    total = await s.scalar(
        select(func.sum(d.refunds.c.amount)).filter_by(payment=p.id, status="processed")
    )
    await s.execute(
        update(d.settlements)
        .where(
            d.settlements.c.order_id == o.id,
            d.settlements.c.status.not_in(["simulated", "recovery_review"]),
        )
        .values(status="review")
    )
    await s.execute(
        update(d.settlements)
        .filter_by(order_id=o.id, status="simulated")
        .values(status="recovery_review")
    )
    await record(s, o.id, o.user, "REFUNDED" if total == o.total else "DELIVERED")


async def process(s, id, uid, provider, accept, restock):
    check(await allowed(s, uid, "moderate"))
    r = await d.lookup(s, d.refunds, id, True)
    check(r and r.status == "requested", "Invalid refund", 409)
    p = await d.lookup(s, d.payments, r.payment)
    o = await d.lookup(s, d.orders, p.order_id, True)
    check(
        not restock or (accept and r.item and o.status == "RETURN_REQUESTED"),
        "Inspect an item before restocking",
        409,
    )
    if not accept:
        check(o.status == "RETURN_REQUESTED", "Cannot reject cancellation refunds", 409)
        status = "rejected"
        await record(s, o.id, o.user, "DELIVERED")
        reference = None
    else:
        status, reference = await provider(p.gateway).refund(p, r)
        check(
            status in ("processed", "pending", "failed"),
            "Unrecognized gateway status",
            502,
        )
    await s.execute(
        update(d.refunds)
        .filter_by(id=id)
        .values(status=status, restock=restock, provider_id=reference)
    )
    await d.add(s, d.audit, user=uid, action=f"refund/{id}/{status}/restock={restock}")
    if status == "processed":
        await complete(s, o, p, await d.lookup(s, d.refunds, id))
    elif status == "failed":
        await record(s, o.id, o.user, "REFUND_FAILED")
    return {"status": status}


@api.get("/admin/settlements")
async def queue(s: DB, uid: UID):
    check(await allowed(s, uid, "moderate"))
    return await d.rows(
        s, select(d.settlements).order_by(d.settlements.c.id.desc()).limit(100)
    )


@api.patch("/admin/settlements/{id}")
async def settle(id: int, s: DB, uid: UID, amount: Decimal, reason: str):
    check(d.local and await allowed(s, uid, "accounts"))
    row = await d.lookup(s, d.settlements, id)
    check(row, "Unknown settlement", 404)
    o = await d.lookup(s, d.orders, row.order_id, True)
    row = await d.lookup(s, d.settlements, id, True)
    check(
        o.status in ("DELIVERED", "REFUNDED") and row.status in ("pending", "review"),
        "Settlement not payable",
        409,
    )
    check(
        0 <= amount <= row.amount
        and amount == amount.quantize(Decimal(".01"))
        and 2 <= len(reason.strip()) <= 200,
        "Invalid adjustment",
        422,
    )
    check(
        not await s.scalar(
            select(d.settlements.c.id).filter_by(
                order_id=o.id, status="recovery_review"
            )
        ),
        "Resolve prior payouts first",
        409,
    )
    paid = await s.scalar(
        select(func.sum(d.settlements.c.amount)).filter_by(
            order_id=o.id, status="simulated"
        )
    )
    refunded = await s.scalar(
        select(func.sum(d.refunds.c.amount)).where(
            d.refunds.c.payment == d.payments.c.id,
            d.payments.c.order_id == o.id,
            d.refunds.c.status == "processed",
        )
    )
    check(
        (paid or 0) + amount <= o.total - (refunded or 0), "Net proceeds exceeded", 409
    )
    await s.execute(
        update(d.settlements).filter_by(id=id).values(amount=amount, status="simulated")
    )
    await d.add(
        s, d.audit, user=uid, action=f"simulation/{id}/{row.amount}/{amount}/{reason}"
    )
    return {"status": "simulated"}


@api.get("/admin/audit")
async def audit(s: DB, uid: UID):
    check(await allowed(s, uid, "accounts"))
    return await d.rows(s, select(d.audit).order_by(d.audit.c.id.desc()).limit(100))
