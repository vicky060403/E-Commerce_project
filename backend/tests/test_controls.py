import asyncio
import io
import uuid
from types import SimpleNamespace

from PIL import Image
from redis.exceptions import ConnectionError as CacheError
from sqlalchemy import select
from test_market import client, login
from test_market import market as fixture

from app import db as d
from app import main, media, telemetry

market = fixture


async def test_login_commit_precedes_response(market):
    import httpx

    observed = []

    async def probe(scope, receive, send):
        async def check_headers(message):
            if message["type"] == "http.response.start":
                async with d.Session() as independent:
                    observed.append(
                        await independent.scalar(
                            select(d.tokens.c.id).filter_by(status="active")
                        )
                    )
            await send(message)

        await main.app(scope, receive, check_headers)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=probe),
        base_url="http://test/api/v1/",
        headers={"x-morrow": "1"},
    ) as browser:
        await login(browser, "buyer")
        assert len(observed) == 1 and observed[0] is not None
        assert (await browser.post("cart/merge")).is_success


async def test_session_race(market):
    async with client() as c, client() as second:
        await login(c, "buyer")
        header = {"cookie": "refresh=" + c.cookies["refresh"]}
        a, b = await asyncio.gather(
            c.post("auth/logout"), second.post("auth/refresh", headers=header)
        )
        assert a.status_code in (200, 401)
        if a.status_code == 200 and b.status_code == 200:
            assert (
                await second.get(
                    "users/me",
                    headers={"Authorization": "Bearer " + b.json()["access"]},
                )
            ).status_code == 401
        await login(c, "buyer")
        header = {"cookie": "refresh=" + c.cookies["refresh"]}
        replies = await asyncio.gather(
            *(second.post("auth/refresh", headers=header) for _ in range(4))
        )
        assert sorted(r.status_code for r in replies) == [200, 401, 401, 401]
        winner = next(r for r in replies if r.status_code == 200)
        assert (
            await second.get(
                "users/me",
                headers={"Authorization": "Bearer " + winner.json()["access"]},
            )
        ).status_code == 401
        assert (
            await c.get("users/me", headers={"Authorization": "Basic invalid"})
        ).status_code == 401
        await login(c, "buyer")
        assert (
            await c.post(
                "auth/change",
                json={"token": "MorrowDemo42!", "password": "a-new-password"},
            )
        ).is_success
        assert (await c.get("users/me")).status_code == 401


async def test_seller_and_admin(market):
    async with client() as admin, client() as c:
        await login(admin, "admin")
        await login(c, "buyer")
        user = (await c.get("users/me")).json()
        directory = "admin/users/search"
        assert not user["manage_accounts"]
        assert (await c.post(directory, json={})).status_code == 403
        actor = (await admin.get("users/me")).json()
        assert actor["manage_accounts"]
        assert (
            await admin.patch(f"admin/users/{actor['id']}?approve=false")
        ).status_code == 403
        assert (await admin.patch("admin/users/9999999")).status_code == 404
        first = (await admin.post(directory, json={"limit": 2})).json()
        second = (
            await admin.post(directory, json={"limit": 2, "before": first["next"]})
        ).json()
        assert len({x["id"] for x in first["items"] + second["items"]}) == 4
        assert second["next"] is None
        found = (await admin.post(directory, json={"query": "BUYER@"})).json()["items"]
        assert len(found) == 1 and found[0]["roles"] == ["customer"]
        assert set(found[0]) == {
            "id",
            "name",
            "email",
            "verified",
            "active",
            "created",
            "roles",
        }
        assert not (await admin.post(directory, json={"query": "%"})).json()["items"]
        assert (await admin.post(directory, json={"limit": 1000})).status_code == 422
        store = (await c.post("sellers", json={"name": "Small Shop"})).json()["id"]
        assert (await c.get("inventory")).status_code == 403
        assert (await admin.get("admin")).json()["sellers"][0]["id"] == store
        assert (await admin.patch(f"admin/sellers/{store}")).is_success
        data = {"price": 99, "mrp": 110, "stock": 5}
        listing = (await c.post("listings/1", json=data)).json()["listing"]
        assert (await c.get(f"inventory/{listing}/history")).json()[0]["delta"] == 5
        assert (await c.get("sellers/settlements")).json() == []
        assert (await c.post("listings/1", json=data)).status_code == 409
        assert (await admin.get("analytics")).json()["orders"] == 0
        assert (
            await admin.post("coupons", json={"code": "SAVE", "days": 7, "percent": 20})
        ).is_success
        assert len((await c.get("coupons")).json()) == 2
        assert (
            await admin.patch("admin/users/" + str(user["id"]) + "?approve=false")
        ).is_success
        assert (await c.get("users/me")).status_code == 401
        assert (await admin.patch("admin/users/" + str(user["id"]))).is_success
        await login(c, "buyer")
        assert (await c.get("users/me")).is_success


async def test_basket_and_filters(market):
    async with client() as c:
        assert (
            await c.get(
                "products?category=Audio&brand=Studio%20Fern&maximum=3500&sort=low"
            )
        ).is_success
        assert (await c.get("categories")).json()
        assert (await c.get("brands")).json()
        assert (await c.get("products?limit=200")).status_code == 422
        assert (await c.put("cart/1", json={"qty": 2})).is_success
        assert (await c.put("cart/1", json={"qty": 0})).is_success
        assert (await c.delete("cart")).is_success
        await login(c, "buyer")
        assert (await c.put("wishlist/1")).is_success
        assert len((await c.get("wishlist")).json()) == 1
        assert (await c.put("wishlist/1?save=false")).is_success
        assert (await c.get("wishlist")).json() == []
        aid = (await c.post("addresses", json={"address": "Somewhere in Pune"})).json()[
            "id"
        ]
        assert (await c.get("addresses")).json()
        assert (await c.delete(f"addresses/{aid}")).is_success
        assert (await c.get("addresses")).json() == []


async def test_product_media(market, monkeypatch):
    data = {}

    def put_object(**kw):
        data[kw["Key"]] = kw["Body"]

    def get_object(**kw):
        if kw["Key"] not in data:
            raise media.ClientError({"Error": {"Code": "NoSuchKey"}}, "GetObject")
        return {"Body": io.BytesIO(data[kw["Key"]])}

    storage = SimpleNamespace(
        head_bucket=lambda **kw: None, put_object=put_object, get_object=get_object
    )
    monkeypatch.setattr(media.boto3, "client", lambda *args, **kw: storage)
    for name in ("storage_key", "storage_secret", "storage_endpoint"):
        monkeypatch.setattr(d.cfg, name, "test")
    async with client() as c, client() as admin:
        await login(c, "fern")
        await login(admin, "admin")
        changes = {
            "title": "Fresh headphones",
            "category": 1,
            "brand": 1,
            "description": "Test",
        }
        assert (await c.put("products/1", json=changes)).is_success
        assert (
            await c.post(
                "products/1/variants",
                json={
                    "sku": "M-V2",
                    "label": "New",
                    "price": 99,
                    "mrp": 110,
                    "stock": 3,
                },
            )
        ).is_success
        assert (
            await c.post("products/1/images", files={"file": ("bad.png", b"invalid")})
        ).status_code == 422
        buf = io.BytesIO()
        Image.new("RGB", (2, 2)).save(buf, format="PNG")
        res = await c.post(
            "products/1/images", files={"file": ("good.png", buf.getvalue())}
        )
        assert res.is_success, res.text
        key = res.json()["url"].split("/")[-1]
        assert (await c.get("media/" + key)).content[8:12] == b"WEBP"
        assert (await c.get("media/" + str(uuid.uuid4()))).status_code == 404
        assert (await admin.patch("admin/products/1")).is_success
        assert len((await c.get("products/1")).json()["offers"]) == 3


async def test_cache_and_errors(market, monkeypatch):
    class Cache:
        count = 0
        value = None

        def pipeline(self):
            return self

        def incr(self, key):
            self.count += 1

        def expire(self, *args):
            pass

        async def execute(self):
            return self.count, True

        async def get(self, key):
            return self.value

        async def setex(self, key, ttl, payload):
            self.value = payload

        async def ping(self):
            return True

    cache = Cache()
    monkeypatch.setattr(main, "cache", cache)
    async with client() as c:
        assert (await c.get("http://test/health")).is_success
        first = await c.get("categories")
        assert cache.value and first.json() == (await c.get("categories")).json()
        assert (
            await c.post("auth/login", headers={"x-morrow": "0"})
        ).status_code == 403
        cache.count = 300
        limited = await c.get("categories")
        assert limited.status_code == 429 and limited.headers["x-request-id"]

        async def fail():
            raise CacheError()

        cache.execute = fail
        assert (await c.get("categories")).status_code == 503
        await telemetry.metrics()
        async with d.Session() as s:
            assert await s.scalar(select(d.roles.c.id))


async def test_repeated_checkout(market):
    async with client() as buyer:
        await login(buyer, "buyer")
        address = (
            await buyer.post("addresses", json={"address": "12 Same Road"})
        ).json()["id"]
        for listing in [3, 1, 4]:
            assert (await buyer.put(f"cart/{listing}", json={"qty": 2})).is_success

        async def checkout():
            return await buyer.post(
                "orders",
                headers={"Idempotency-Key": "same-retry-123"},
                json={"address": address, "code": "HELLO10"},
            )

        replies = await asyncio.wait_for(
            asyncio.gather(*(checkout() for _ in range(8))), timeout=25
        )
        assert all(r.status_code == 201 for r in replies)
        ids = {r.json()["id"] for r in replies}
        assert len(ids) == 1
        oid = ids.pop()
        async with d.Session() as s:
            assert len(await d.rows(s, select(d.uses))) == 1
            assert len(await d.rows(s, select(d.items))) == 3
            assert sum(await s.scalars(select(d.inventory.c.reserved))) == 6
        assert (await buyer.post(f"orders/{oid}/cancel")).is_success
        async with d.Session() as s:
            assert sum(await s.scalars(select(d.inventory.c.reserved))) == 0
            assert not await d.rows(s, select(d.uses))
