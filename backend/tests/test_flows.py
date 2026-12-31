import pytest
from sqlalchemy import func, select, update
from test_market import client, login
from test_market import market as market_fixture

from app import db as d
from app.auth import now
from app.workers import dispatch, expire_batch

market = market_fixture


async def checkout(c):
    await login(c, "buyer")
    addr = (await c.post("addresses", json={"address": "Test Street, Town"})).json()[
        "id"
    ]
    for id in (1, 3):
        assert (await c.put("cart/" + str(id), json={"qty": 1})).is_success
    res = await c.post(
        "orders", json={"address": addr}, headers={"Idempotency-Key": "market-test"}
    )
    assert res.is_success, res.text
    return res.json()["id"]


@pytest.mark.asyncio
async def test_expiry_outbox(market):
    async with client() as buyer:
        oid = await checkout(buyer)
        async with d.Session.begin() as s:
            await s.execute(update(d.orders).filter_by(id=oid).values(expires=now()))
        await expire_batch()
        await expire_batch()
        await dispatch(1)
        await dispatch(1)
        assert len((await buyer.get("notifications")).json()) == 1
        assert (await buyer.get(f"orders/{oid}")).json()["status"] == "EXPIRED"
        async with d.Session() as s:
            assert await s.scalar(select(func.sum(d.inventory.c.reserved))) == 0


@pytest.mark.asyncio
async def test_fulfilment(market):
    async with client() as buyer, client() as admin:
        oid = await checkout(buyer)
        assert (await buyer.post(f"payments/{oid}/start")).is_success
        assert (await buyer.post(f"payments/{oid}/verify", json={})).is_success
        assert (await buyer.get("admin")).status_code == 403
        for vendor in ("fern", "north"):
            async with client() as c:
                await login(c, vendor)
                stock = (await c.get("inventory")).json()[0]
                changes = {**stock, "stock": stock["available"]}
                path = "inventory/" + str(stock["id"])
                assert (await c.put(path, json=changes)).is_success
                assert (await c.put(path, json=changes)).status_code == 409
                sh = (await c.get("shipments")).json()[0]
                url = "shipments/" + str(sh["id"])
                assert (await c.patch(url + "?status=DELIVERED")).status_code == 409
                for status in [
                    "PROCESSING",
                    "SHIPPED",
                    "OUT_FOR_DELIVERY",
                    "DELIVERED",
                ]:
                    assert (await c.patch(url + "?status=" + status)).is_success
                if vendor == "fern":
                    assert (await buyer.get(f"orders/{oid}")).json()[
                        "status"
                    ] == "CONFIRMED"
        assert (await buyer.get(f"orders/{oid}")).json()["status"] == "DELIVERED"
        assert (
            await buyer.post("reviews/1", json={"rating": 5, "body": "Great"})
        ).is_success
        await login(admin, "admin")
        initial = (await admin.get("admin/settlements")).json()[1]
        paid = initial["id"]
        assert (
            await admin.patch(f"admin/settlements/{paid}?reason=delivered&amount=100")
        ).is_success
        page = (await buyer.get("orders?expand=true")).json()
        item = page[0]["order_items"][0]
        query = f"refunds/{oid}?amount=10&item={item['id']}&units=1"
        first = (await buyer.post(query)).json()["id"]
        assert (await admin.patch(f"refunds/{first}?accept=false")).is_success
        second = (await buyer.post(query)).json()["id"]
        assert (await admin.patch(f"refunds/{second}?restock=true")).is_success
        assert (await admin.patch(f"refunds/{second}?restock=true")).status_code == 409
        assert (await buyer.post(query)).status_code == 409
        async with d.Session() as s:
            assert (
                await s.scalar(
                    select(d.inventory.c.available).filter_by(listing=item["listing"])
                )
                == 12
            )
        for amount in (5379,):
            r = await buyer.post(f"refunds/{oid}?amount={amount}")
            assert r.is_success, r.text
            path = "refunds/" + str(r.json()["id"])
            assert (await buyer.patch(path)).status_code == 403
            assert (await admin.patch(path)).is_success
        assert (await buyer.get(f"orders/{oid}")).json()["status"] == "REFUNDED"

        settlement = (await admin.get("admin/settlements")).json()[0]
        path = f"admin/settlements/{settlement['id']}?reason=refunded&amount=0"
        assert (await buyer.patch(path)).status_code == 403
        assert (await admin.patch(path)).status_code == 409
        reclaim = f"admin/settlements/{paid}/recover"
        body = {"amount": "100.00", "reason": "Full refund"}
        assert (await buyer.post(reclaim, json=body)).status_code == 403
        assert (
            await admin.post(reclaim, json={**body, "amount": "99"})
        ).status_code == 409
        assert (await admin.post(reclaim, json=body)).is_success
        assert (await admin.post(reclaim, json=body)).status_code == 409
        assert (await admin.patch(path)).is_success
        assert (await admin.patch(path)).status_code == 409
        assert (await admin.get("admin/audit")).json()


@pytest.mark.asyncio
async def test_mail_failure_and_session_controls(market, monkeypatch):
    from app import workers

    def fail(*args):
        raise OSError()

    monkeypatch.setattr(workers, "email", fail)
    async with client() as c:
        await login(c, "buyer")
        user = (await c.patch("users/me", json={"name": "New buyer"})).json()
        async with d.Session.begin() as s:
            event = await d.add(
                s, d.events, user=user["id"], message="email|verify|test"
            )
        for _ in range(6):
            await dispatch(event)
        async with d.Session() as s:
            row = await d.lookup(s, d.events, event)
            assert row.failures == 5 and row.status == "dead"
        sid = (await c.get("auth/sessions")).json()[0]["id"]
        assert (await c.delete(f"auth/sessions/{sid}")).is_success
        assert (await c.get("users/me")).status_code == 401


async def test_delivery_retry(market):
    from app.auth import stamp

    async with client() as admin, client() as buyer:
        await login(admin, "admin")
        await login(buyer, "buyer")
        uid = (await buyer.get("users/me")).json()["id"]
        async with d.Session.begin() as s:
            user = await d.lookup(s, d.users, uid)
            good = await d.add(
                s,
                d.events,
                user=uid,
                message="email|reset|" + stamp(user, "reset"),
                status="dead",
                failures=5,
            )
            bad = await d.add(
                s,
                d.events,
                user=uid,
                message="email|reset|expired",
                status="dead",
                failures=5,
            )
        assert (await buyer.get("admin/deliveries")).status_code == 403
        result = await admin.get("admin/deliveries")
        assert len(result.json()) == 2 and "message" not in result.text
        path = f"admin/deliveries/{good}/retry"
        assert (await admin.post(path)).json()["status"] == "pending"
        assert (await admin.post(path)).status_code == 409
        assert (await admin.post(f"admin/deliveries/{bad}/retry")).json()[
            "status"
        ] == "expired"
        assert not (await admin.get("admin/deliveries")).json()
