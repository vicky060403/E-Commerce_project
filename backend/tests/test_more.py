import hmac
import json

import pytest
from sqlalchemy import update
from test_flows import checkout
from test_market import client, login
from test_market import market as fixture

from app import db as d

market = fixture


@pytest.mark.asyncio
async def test_signed_webhook(market, monkeypatch):
    async with client() as c:
        id = await checkout(c)
        async with d.Session.begin() as s:
            await s.execute(
                update(d.payments).filter_by(order_id=id).values(gateway="order_demo")
            )
        monkeypatch.setattr(d.cfg, "razor_key", "rzp_test_example")
        monkeypatch.setattr(d.cfg, "webhook_secret", "local_test")
        event = {
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "order_id": "order_demo",
                        "currency": "INR",
                        "amount": 538900,
                        "status": "captured",
                        "id": "pay_test",
                    }
                }
            },
        }
        body = json.dumps(event).encode()

        def post(signature):
            return c.post(
                "payments/webhook",
                content=body,
                headers={"X-Razorpay-Signature": signature},
            )

        assert (await post("bad")).status_code == 400
        signature = hmac.digest(b"local_test", body, "sha256").hex()
        assert (await post(signature)).json()["status"] == "paid"
        assert (await post(signature)).json()["duplicate"]
        assert len((await c.get(f"payments/{id}")).json()["attempts"]) == 1


@pytest.mark.asyncio
async def test_moderation_and_reset(market):
    async with client() as seller, client() as admin, client() as other:
        await login(seller, "fern")
        await login(other, "north")
        await login(admin, "admin")
        payload = dict(
            title="Apricot Stand",
            description="holder",
            category=2,
            brand=1,
            sku="DEMO9",
            price="49.99",
            mrp="59.99",
            stock=3,
            label="Blue",
        )
        result = await seller.post("products", json=payload)
        assert result.status_code == 201, result.text
        id = result.json()["id"]
        assert (await other.delete(f"products/{id}")).status_code == 403
        assert (await seller.get(f"products/{id}")).status_code == 404
        assert (await admin.patch(f"admin/products/{id}")).is_success
        assert (await other.get(f"products/{id}")).is_success
        assert (await seller.delete(f"products/{id}")).is_success
        assert (await other.get(f"products/{id}")).status_code == 404
        email = "north@morrow.example.com"
        token = (await other.post("auth/forgot", json={"email": email})).json()[
            "development_token"
        ]
        data = {"token": token, "password": "changedPassword"}
        assert (await other.post("auth/reset", json=data)).is_success
        assert (await other.post("auth/reset", json=data)).status_code == 403
        assert (await other.get("users/me")).status_code == 401
        assert (
            await other.post(
                "auth/login", json={"email": email, "password": data["password"]}
            )
        ).is_success
