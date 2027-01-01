import secrets
from datetime import UTC, datetime, timedelta
from decimal import Decimal as D
from typing import Annotated

from fastapi import (
    APIRouter,
    Body,
    Depends,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
)
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.dialects.postgresql import insert

from app import db as d
from app.auth import DB, UID, allowed, check, current, decode, encode, now
from app.catalog import i, listing_col, offers, seller

api = APIRouter()


async def basket(s, owner, uid=None, table=d.carts):
    await s.execute(
        insert(table).values(owner=owner, user=uid).on_conflict_do_nothing()
    )
    return await s.scalar(
        select(table.c.id).where(table.c.owner == owner).with_for_update()
    )


def guest_key(r):
    raw = r.cookies.get("guest")
    if raw:
        try:
            return decode(raw, "guest")["key"]
        except HTTPException:
            return None
    return None


async def cart_id(r: Request, res: Response, s: DB, uid=Depends(current)):
    if uid:
        return await basket(s, str(uid), uid)
    key = guest_key(r)
    if not key:
        key = secrets.token_urlsafe()
        res.set_cookie(
            "guest",
            encode(kind="guest", key=key, exp=now() + timedelta(days=30)),
            httponly=True,
            secure=not d.local,
            samesite="strict",
            max_age=2592000,
        )
    return await basket(s, key)


CID = Annotated[int, Depends(cart_id)]


@api.post("/cart/merge")
async def merge(s: DB, uid: UID, r: Request, res: Response):
    dest = await basket(s, str(uid), uid)
    if key := guest_key(r):
        src = await basket(s, key)
        for line in await d.rows(s, select(d.cart).filter_by(cart=src)):
            await s.execute(
                insert(d.cart)
                .values(cart=dest, listing=line.listing, qty=line.qty)
                .on_conflict_do_update(
                    index_elements=["cart", "listing"],
                    set_={"qty": func.least(99, d.cart.c.qty + line.qty)},
                )
            )
        await s.execute(delete(d.cart).filter_by(cart=src))
        res.delete_cookie("guest")
    return {"ok": True}


@api.put("/cart/{id}")
async def change(
    id: int, qty: Annotated[int, Body(embed=True, ge=0, le=99)], s: DB, cid: CID
):
    if qty:
        row = await d.one(s, offers().where(listing_col.id == id))
        check(row and row.available >= qty, "Insufficient stock", 409)
        await s.execute(
            insert(d.cart)
            .values(cart=cid, listing=id, qty=qty)
            .on_conflict_do_update(
                index_elements=["cart", "listing"], set_={"qty": qty}
            )
        )
    else:
        await s.execute(delete(d.cart).filter_by(cart=cid, listing=id))
    return {"ok": True}


@api.delete("/cart")
async def clear(s: DB, cid: CID):
    await s.execute(delete(d.cart).filter_by(cart=cid))
    return {"ok": True}


@api.get("/wishlist")
async def wishlist(s: DB, uid: UID):
    return await d.rows(
        s,
        offers().where(
            d.wish.c.listing == listing_col.id,
            d.wishes.c.id == d.wish.c.wishlist,
            d.wishes.c.user == uid,
        ),
    )


@api.put("/wishlist/{id}")
async def toggle(id: int, s: DB, uid: UID, save: bool = True):
    wid = await basket(s, str(uid), uid, d.wishes)
    if save:
        await s.execute(
            insert(d.wish).values(wishlist=wid, listing=id).on_conflict_do_nothing()
        )
    else:
        await s.execute(delete(d.wish).filter_by(wishlist=wid, listing=id))
    return {"saved": save}


def pricing(lines, percent):
    subtotal = sum((x.price * x.qty for x in lines), D(0))
    discount = (subtotal * percent / 100).quantize(D(".01"))
    shipping = D(49 if 0 < subtotal < 999 else 0)
    tax = ((subtotal - discount) * D(d.cfg.tax_rate)).quantize(D(".01"))
    return {
        k: str(v)
        for k, v in dict(
            subtotal=subtotal,
            discount=discount,
            shipping=shipping,
            tax=tax,
            total=subtotal - discount + shipping + tax,
        ).items()
    }


async def quote(s, cid, code, lock=False, listing=None):
    x = d.cart.c
    q = (
        offers()
        .add_columns(x.qty, x.listing, listing_col.seller)
        .where(x.cart == cid, x.listing == listing_col.id)
        .order_by(listing_col.id)
    )
    if listing is not None:
        q = q.where(x.listing == listing)
    if lock:
        await s.execute(
            select(listing_col.id)
            .where(x.cart == cid, x.listing == listing_col.id)
            .order_by(listing_col.id)
            .with_for_update(of=d.listings)
        )
        await s.execute(
            select(i.id)
            .where(x.cart == cid, x.listing == i.listing)
            .order_by(i.listing)
            .with_for_update(of=d.inventory)
        )
    lines = await d.rows(s, q)
    coupon = None
    if code:
        coupon = await d.one(
            s,
            select(d.coupons)
            .filter_by(code=code.upper())
            .where(d.coupons.c.expires > now()),
        )
        check(coupon, "Invalid coupon", 422)
    return lines, pricing(lines, coupon.percent if coupon else 0), coupon


@api.get("/cart")
async def cart(s: DB, cid: CID, code: str = "", listing: int | None = None):
    lines, total, _ = await quote(s, cid, code, listing=listing)
    return dict(lines=lines, **total)


@api.get("/coupons")
async def coupons(s: DB):
    return await d.rows(s, select(d.coupons).where(d.coupons.c.expires > now()))


class Checkout(BaseModel):
    listing: int | None = Field(None, gt=0)
    address: int
    code: str = Field("", max_length=60)


async def record(s, oid, uid, status):
    await s.execute(update(d.orders).filter_by(id=oid).values(status=status))
    await d.add(s, d.history, order_id=oid, status=status)
    await d.add(s, d.events, user=uid, message=f"Order #{oid} · {status}")


async def stock(s, line, oid, reason):
    qty = line.qty
    delta = {"hold": -qty, "sell": 0, "release": qty, "restore": qty}[reason]
    reserved = {"hold": qty, "sell": -qty, "release": -qty, "restore": 0}[reason]
    left = await s.scalar(
        update(d.inventory)
        .where(
            i.listing == line.listing,
            i.available + delta >= 0,
            i.reserved + reserved >= 0,
        )
        .values(
            available=i.available + delta,
            reserved=i.reserved + reserved,
            version=i.version + 1,
        )
        .returning(i.available)
    )
    check(left is not None, "Insufficient stock", 409)
    await d.add(
        s, d.moves, listing=line.listing, order_id=oid, reason=reason, delta=delta
    )
    if reason == "hold" and left <= 3:
        owner = await s.scalar(
            select(d.sellers.c.user).where(
                listing_col.id == line.listing, listing_col.seller == d.sellers.c.id
            )
        )
        await d.add(
            s, d.events, user=owner, message=f"Low stock on listing {line.listing}"
        )


async def checkout(s, uid, data, key):
    cid = await basket(s, str(uid), uid)
    previous = await d.one(s, select(d.keys).filter_by(user=uid, key=key))
    if previous:
        check(
            previous.request == data.model_dump_json(exclude_none=True),
            "Key already used",
            409,
        )
        return await d.lookup(s, d.orders, previous.order_id)
    address = await d.lookup(s, d.addresses, data.address)
    check(address and address.user == uid)
    lines, totals, coupon = await quote(s, cid, data.code, True, data.listing)
    check(
        lines
        and len(lines)
        == (
            1
            if data.listing
            else await s.scalar(
                select(func.count()).select_from(d.cart).filter_by(cart=cid)
            )
        ),
        "Empty cart or unavailable items",
        409,
    )
    oid = await d.add(
        s,
        d.orders,
        user=uid,
        address=address.address,
        total=D(totals["total"]),
        breakdown=totals,
        expires=now() + timedelta(minutes=15),
    )
    await d.add(
        s,
        d.keys,
        user=uid,
        key=key,
        request=data.model_dump_json(exclude_none=True),
        order_id=oid,
    )
    if coupon:
        await d.add(s, d.uses, user=uid, coupon=coupon.id, order_id=oid)
    await s.execute(
        d.items.insert(),
        [
            dict(
                order_id=oid,
                listing=line.id,
                title=f"{line.title} \u00b7 {line.label}",
                store=line.store,
                seller=line.seller,
                price=line.price,
                qty=line.qty,
            )
            for line in lines
        ],
    )
    await s.execute(
        d.reservations.insert(),
        [dict(order_id=oid, listing=line.id, qty=line.qty) for line in lines],
    )
    for line in lines:
        await stock(s, line, oid, "hold")
    await d.add(s, d.payments, order_id=oid)
    await record(s, oid, uid, "PENDING_PAYMENT")
    if data.listing:
        await s.execute(delete(d.cart).filter_by(cart=cid, listing=data.listing))
    else:
        await clear(s, cid)
    return await d.lookup(s, d.orders, oid)


@api.post("/orders", status_code=201)
async def order(
    s: DB,
    uid: UID,
    data: Checkout,
    key: Annotated[str, Header(alias="Idempotency-Key", min_length=8, max_length=100)],
):
    return await checkout(s, uid, data, key)


@api.get("/orders")
async def orders(
    s: DB,
    uid: UID,
    before: int = 2147483647,
    expand: bool = False,
    q: str = Query("", max_length=100),
    status: list[str] = Query(default=[]),
    period: str = Query("", pattern="^(|recent|older|[12][0-9]{3})$"),
):
    o = d.orders.c
    stmt = select(d.orders).where(o.user == uid, o.id < before)
    if status:
        stmt = stmt.where(o.status.in_(status))
    if q.strip():
        term = q.strip()
        matches = (
            select(d.items.c.id)
            .where(
                d.items.c.order_id == o.id,
                or_(
                    d.items.c.title.icontains(term, autoescape=True),
                    d.items.c.store.icontains(term, autoescape=True),
                ),
            )
            .exists()
        )
        number = term.removeprefix("#")
        if number.isascii() and number.isdigit() and int(number) <= 2147483647:
            stmt = stmt.where(or_(matches, o.id == int(number)))
        else:
            stmt = stmt.where(matches)
    if period == "recent":
        stmt = stmt.where(o.created >= now() - timedelta(days=30))
    elif period == "older":
        stmt = stmt.where(o.created < datetime(now().year - 2, 1, 1, tzinfo=UTC))
    elif period:
        year = int(period)
        stmt = stmt.where(
            o.created >= datetime(year, 1, 1, tzinfo=UTC),
            o.created < datetime(year + 1, 1, 1, tzinfo=UTC),
        )
    page = await d.rows(
        s,
        stmt.order_by(d.orders.c.id.desc()).limit(50),
    )

    if not expand:
        return page
    result = {x.id: dict(x) for x in page}
    for table in (d.items, d.shipments, d.payments, d.history):
        for order in result.values():
            order[table.name] = []
        related = select(table)
        if table is d.items:
            v = d.variants.c
            image = (
                select(d.images.c.url)
                .where(d.images.c.product == v.product)
                .order_by(d.images.c.id)
                .limit(1)
                .scalar_subquery()
            )
            related = (
                select(table, v.product, image.label("image"))
                .join_from(table, d.listings, listing_col.id == table.c.listing)
                .join(d.variants, v.id == listing_col.variant)
            )
        for row in await d.rows(
            s,
            related.where(table.c.order_id.in_(result.keys())).order_by(table.c.id),
        ):
            result[row.order_id][table.name].append(row)
    return list(result.values())


async def mine(s, id, uid, lock=True):
    o = await d.lookup(s, d.orders, id, lock)
    check(o and o.user == uid, "Order missing", 404)
    return o


@api.get("/orders/{id}")
async def detail(id: int, s: DB, uid: UID):
    o = await mine(s, id, uid, False)
    return dict(
        o,
        **{
            t.name: await d.rows(s, select(t).filter_by(order_id=id).order_by(t.c.id))
            for t in (d.items, d.history, d.shipments, d.payments)
        },
    )


async def finish(s, o, status):
    check(o.status == "PENDING_PAYMENT", "Order already processed", 409)
    paid = status == "CONFIRMED"
    if paid:
        check(o.expires > now(), "Reservation expired", 409)
    for line in await d.rows(
        s,
        select(d.reservations)
        .filter_by(order_id=o.id, status="held")
        .order_by(d.reservations.c.listing),
    ):
        await stock(s, line, o.id, "sell" if paid else "release")
    await s.execute(
        update(d.reservations)
        .filter_by(order_id=o.id)
        .values(status="sold" if paid else "released")
    )
    if paid:
        for vendor in await s.scalars(
            select(d.items.c.seller).filter_by(order_id=o.id).distinct()
        ):
            await d.add(s, d.shipments, order_id=o.id, seller=vendor)
    else:
        await s.execute(delete(d.uses).filter_by(order_id=o.id))
        await s.execute(
            update(d.payments).filter_by(order_id=o.id).values(status="closed")
        )
    await record(s, o.id, o.user, status)


@api.post("/orders/{id}/cancel")
async def cancel(id: int, s: DB, uid: UID):
    o = await mine(s, id, uid)
    if o.status == "PENDING_PAYMENT":
        await finish(s, o, "CANCELLED")
    elif o.status == "CONFIRMED":
        shipments = await d.rows(s, select(d.shipments).filter_by(order_id=id))
        check(
            all(x.status == "CONFIRMED" for x in shipments), "Already processing", 409
        )
        for x in await d.rows(
            s, select(d.items).filter_by(order_id=id).order_by(d.items.c.listing)
        ):
            await stock(s, x, id, "restore")
        await s.execute(
            update(d.shipments).filter_by(order_id=id).values(status="CANCELLED")
        )
        await record(s, id, uid, "CANCELLED")
        await d.add(
            s,
            d.refunds,
            payment=await s.scalar(select(d.payments.c.id).filter_by(order_id=id)),
            amount=o.total,
        )
    else:
        check(False, "Cannot cancel", 409)
    return {"status": "CANCELLED"}


steps = ["CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"]


@api.get("/shipments")
async def shipments(s: DB, uid: UID):
    vendor = await seller(s, uid)
    shipments = await d.rows(
        s,
        select(d.shipments, d.orders.c.address)
        .where(d.shipments.c.seller == vendor, d.orders.c.id == d.shipments.c.order_id)
        .order_by(d.shipments.c.id.desc()),
    )
    result: dict[int, dict] = {x.order_id: dict(x, lines=[]) for x in shipments}
    for line in await d.rows(
        s,
        select(d.items)
        .filter_by(seller=vendor)
        .where(d.items.c.order_id.in_(result.keys())),
    ):
        result[line.order_id]["lines"].append(line)
    return list(result.values())


@api.patch("/shipments/{id}")
async def ship(id: int, s: DB, uid: UID, status: str, tracking: str = ""):
    vendor = await seller(s, uid)
    sh = await d.lookup(s, d.shipments, id)
    check(sh and sh.seller == vendor)
    o = await d.lookup(s, d.orders, sh.order_id, True)
    sh = await d.lookup(s, d.shipments, id, True)
    check(
        o.status in steps
        and sh.status in steps
        and status in steps
        and steps.index(status) == steps.index(sh.status) + 1,
        "Invalid transition",
        409,
    )
    await s.execute(
        update(d.shipments)
        .filter_by(id=id)
        .values(status=status, tracking=tracking or sh.tracking)
    )
    state = min(
        (await s.scalars(select(d.shipments.c.status).filter_by(order_id=o.id))),
        key=steps.index,
    )
    if state != o.status:
        await record(s, o.id, o.user, state)
    if state == "DELIVERED":
        goods = await d.rows(
            s,
            select(
                d.items.c.seller,
                func.sum(d.items.c.qty * d.items.c.price).label("gross"),
            )
            .where(d.items.c.order_id == o.id)
            .group_by(d.items.c.seller)
            .order_by(d.items.c.seller),
        )
        net = D(o.breakdown["subtotal"]) - D(o.breakdown["discount"])
        remaining = net
        for idx, group in enumerate(goods):
            share = (
                remaining
                if idx == len(goods) - 1
                else (net * group.gross / D(o.breakdown["subtotal"])).quantize(D(".01"))
            )
            await d.add(
                s, d.settlements, order_id=o.id, seller=group.seller, amount=share
            )
            remaining -= share
    return {"status": state}


@api.get("/sellers/settlements")
async def settlements(s: DB, uid: UID):
    return await d.rows(s, select(d.settlements).filter_by(seller=await seller(s, uid)))


@api.get("/inventory/{id}/history")
async def movements(id: int, s: DB, uid: UID):
    vendor = await seller(s, uid)
    check(
        await s.scalar(
            select(listing_col.id).where(
                listing_col.id == id, listing_col.seller == vendor
            )
        )
    )
    return await d.rows(
        s,
        select(d.moves).filter_by(listing=id).order_by(d.moves.c.id.desc()).limit(100),
    )


@api.post("/coupons")
async def new_coupon(
    s: DB,
    uid: UID,
    code: Annotated[str, Body(pattern="^[A-Z0-9]{3,25}$")],
    percent: Annotated[int, Body(ge=1, le=99)],
    days: Annotated[int, Body(ge=1, le=365)],
):
    check(await allowed(s, uid, "moderate"))
    return {
        "id": await d.add(
            s,
            d.coupons,
            code=code,
            percent=percent,
            expires=now() + timedelta(days=days),
        )
    }


@api.get("/notifications")
async def notifications(s: DB, uid: UID):
    return await d.rows(
        s, select(d.notes).filter_by(user=uid).order_by(d.notes.c.id.desc()).limit(50)
    )


@api.get("/analytics")
async def analytics(s: DB, uid: UID):
    check(await allowed(s, uid, "moderate"))
    return await d.one(
        s,
        select(
            func.count().label("orders"), func.sum(d.orders.c.total).label("gross")
        ).where(d.orders.c.status.in_(steps)),
    )
