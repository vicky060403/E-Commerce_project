import asyncio
import os
import subprocess
import uuid

import asyncpg
import httpx
import pytest
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app import db as d
from app.main import app
from app.seed import seed


@pytest.fixture
async def market(monkeypatch):
    from app import main

    monkeypatch.setattr(main, "cache", None)
    assert d.local
    name = "test_" + uuid.uuid4().hex
    url = d.cfg.database_url
    conn = await asyncpg.connect(url.replace("+asyncpg", ""))
    await conn.execute("CREATE DATABASE " + name)
    target = url.rsplit("/", 1)[0] + "/" + name
    engine = create_async_engine(target)
    monkeypatch.setattr(
        d, "Session", async_sessionmaker(engine, expire_on_commit=False)
    )
    monkeypatch.setattr(d.cfg, "environment", "test")
    monkeypatch.setattr(d.cfg, "razor_key", "")
    try:
        import sys

        subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "head"],
            env={**os.environ, "DATABASE_URL": target},
            check=True,
        )
        async with d.Session.begin() as s:
            await seed(s)
        yield
    finally:
        await engine.dispose()
        await conn.execute("DROP DATABASE " + name)
        await conn.close()


def client():
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test/api/v1/",
        headers={"x-morrow": "1"},
    )


async def login(c, name):
    res = await c.post(
        "auth/login",
        json={"email": name + "@morrow.example.com", "password": "MorrowDemo42!"},
    )
    assert res.status_code == 200, res.text
    c.headers["authorization"] = "Bearer " + res.json()["access"]


@pytest.mark.asyncio
async def test_shop_expansion(market):
    async with d.Session.begin() as s:
        await seed(s)
    async with client() as c, client() as admin:
        products = (await c.get("products?limit=40")).json()
        assert len({item["product"] for item in products}) == 32
        message = {"message": "Help with my order"}
        assert (await c.post("contact", json=message)).status_code == 401
        await login(c, "buyer")
        assert (await c.post("contact", json=message)).status_code == 201
        assert not (await c.get("notifications")).json()
        await login(admin, "admin")
        assert (
            message["message"]
            in (await admin.get("notifications")).json()[0]["message"]
        )


@pytest.mark.asyncio
async def test_rotation(market):
    async with client() as c:
        data = dict(email="user@example.com", password="long-password", name="User")
        token = (await c.post("auth/register", json=data)).json()["development_token"]
        assert (await c.post("auth/verify", json={"token": token})).is_success
        assert (await c.post("auth/login", json=data)).is_success
        old = c.cookies["refresh"]
        new = (await c.post("auth/refresh")).json()["access"]
        assert (
            await c.post("auth/refresh", headers={"cookie": "refresh=" + old})
        ).status_code == 401
        assert (
            await c.get("users/me", headers={"authorization": "Bearer " + new})
        ).status_code == 401


@pytest.mark.asyncio
async def test_last_item(market):
    async with d.Session.begin() as s:
        await s.execute(update(d.inventory).filter_by(listing=1).values(available=1))
    async with client() as a, client() as b:
        assert len((await a.get("products?q=Arc")).json()) == 2
        for c, user in [(a, "buyer"), (b, "north")]:
            assert (await c.put("cart/1", json={"qty": 1})).is_success
            await login(c, user)
            assert (await c.post("cart/merge")).is_success
            assert (await c.get("cart?code=HELLO10")).json()["total"] == "3149.10"
            assert (
                await c.post("addresses", json={"address": "10 Example Road"})
            ).is_success

        def order(c, id):
            return c.post(
                "orders", headers={"Idempotency-Key": "checkout1"}, json={"address": id}
            )

        results = await asyncio.gather(order(a, 1), order(b, 2))
        assert sorted(r.status_code for r in results) == [201, 409]
        k = 0 if results[0].is_success else 1
        winner, other = (a, b) if not k else (b, a)
        oid = results[k].json()["id"]
        assert (await order(winner, k + 1)).json()["id"] == oid
        assert (await other.get(f"orders/{oid}")).status_code == 404
        assert (await winner.post(f"payments/{oid}/start")).is_success
        for fail in [True, False, False]:
            assert (
                await winner.post(f"payments/{oid}/verify", json={"fail": fail})
            ).json()["status"] == ("failed" if fail else "paid")
        assert (await winner.get(f"orders/{oid}/invoice")).is_success
        async with d.Session() as s:
            row = await d.one(s, select(d.inventory).filter_by(listing=1))
            assert row.available == row.reserved == 0
        assert (await winner.post(f"orders/{oid}/cancel")).is_success
        async with d.Session() as s:
            assert (
                await s.scalar(select(d.inventory.c.available).filter_by(listing=1))
                == 1
            )
