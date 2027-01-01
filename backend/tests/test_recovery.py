import hmac
import json

import httpx
import pytest
from fastapi import HTTPException
from sqlalchemy import func, select, update
from test_flows import checkout
from test_market import client
from test_market import market as fixture

from app import db as d
from app import payments, workers
from app.auth import now

market = fixture


def test_payments_cannot_switch_provider(monkeypatch):
    monkeypatch.setattr(d.cfg, "razor_key", "")
    with pytest.raises(HTTPException):
        payments.provider("order_external")
    monkeypatch.setattr(d.cfg, "razor_key", "rzp_test_fixture")
    monkeypatch.setattr(d.cfg, "razor_secret", "fixture")
    with pytest.raises(HTTPException):
        payments.provider("mock_7")


@pytest.mark.asyncio
@pytest.mark.parametrize("cancelled", [True, False])
async def test_late_capture(market, monkeypatch, cancelled):
    stock = select(d.inventory.c.listing, d.inventory.c.available).order_by(
        d.inventory.c.listing
    )
    async with d.Session() as s:
        before = (await s.execute(stock)).all()
    async with client() as buyer:
        oid = await checkout(buyer)
        async with d.Session.begin() as s:
            await s.execute(
                update(d.payments).filter_by(order_id=oid).values(gateway="order_late")
            )
            if not cancelled:
                await s.execute(
                    update(d.orders).filter_by(id=oid).values(expires=now())
                )
        if cancelled:
            assert (await buyer.post(f"orders/{oid}/cancel")).is_success
        monkeypatch.setattr(d.cfg, "razor_key", "rzp_test_fixture")
        monkeypatch.setattr(d.cfg, "webhook_secret", "fixture")
        item = dict(
            order_id="order_late",
            id="pay_late",
            amount=538900,
            currency="INR",
            status="captured",
        )

        async def gateway(*args):
            return {"items": [item]}

        monkeypatch.setattr(workers, "gateway", gateway)
        if cancelled:
            await workers.reconcile_batch()
        for n in range(2):
            body = json.dumps(
                {
                    "event": "payment.captured",
                    "created_at": n,
                    "payload": {"payment": {"entity": item}},
                }
            ).encode()
            res = await buyer.post(
                "payments/webhook",
                content=body,
                headers={
                    "X-Razorpay-Signature": hmac.digest(
                        b"fixture", body, "sha256"
                    ).hex()
                },
            )
            assert res.json() == {"status": "late_capture"}
        await workers.reconcile_batch()
        data = (await buyer.get(f"payments/{oid}")).json()
        assert len(data["refunds"]) == len(data["attempts"]) == 1
        assert (await buyer.get(f"orders/{oid}")).json()["status"] == "REFUND_PENDING"
        async with d.Session() as s:
            assert await s.scalar(select(func.sum(d.inventory.c.reserved))) == 0
            assert (await s.execute(stock)).all() == before


@pytest.mark.asyncio
async def test_fault_isolation_and_refund_retry(market, monkeypatch):
    async with client() as c:
        oid = await checkout(c)
        async with d.Session.begin() as s:
            pid = await s.scalar(
                update(d.payments)
                .filter_by(order_id=oid)
                .values(gateway="order_ok")
                .returning(d.payments.c.id)
            )
            rid = await d.add(
                s,
                d.refunds,
                payment=pid,
                amount=5389,
                provider_id="rfnd_1",
                status="pending",
            )
        monkeypatch.setattr(d.cfg, "razor_key", "rzp_test_fixture")

        async def gateway(method, path):
            if path.startswith("refunds"):
                raise httpx.ReadTimeout("timeout")
            return {
                "items": [
                    dict(
                        order_id="order_ok",
                        id="pay_ok",
                        amount=538900,
                        currency="INR",
                        status="captured",
                    )
                ]
            }

        monkeypatch.setattr(workers, "gateway", gateway)
        await workers.reconcile_batch()
        assert (await c.get(f"orders/{oid}")).json()["status"] == "CONFIRMED"

        async def refund(method, path):
            return dict(
                id="rfnd_1",
                payment_id="pay_ok",
                amount=538900,
                currency="INR",
                status="processed",
            )

        monkeypatch.setattr(workers, "gateway", refund)
        await workers.reconcile_batch()
        await workers.reconcile_batch()
        async with d.Session() as s:
            assert (await d.lookup(s, d.refunds, rid)).status == "processed"
            assert (await d.lookup(s, d.orders, oid)).status == "REFUNDED"


@pytest.mark.asyncio
async def test_gateway_timeout(monkeypatch):
    async def timeout(*args, **kwargs):
        raise httpx.ReadTimeout("timeout")

    monkeypatch.setattr(httpx.AsyncClient, "request", timeout)
    with pytest.raises(HTTPException) as failure:
        await payments.gateway("GET", "orders/demo")
    assert failure.value.status_code == 504
