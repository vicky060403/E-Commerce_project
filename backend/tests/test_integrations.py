import hmac
from decimal import Decimal
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app import db, payments, workers


@pytest.mark.asyncio
async def test_gateway_contract(monkeypatch):
    monkeypatch.setattr(db.cfg, "razor_key", "rzp_test_fixture")
    monkeypatch.setattr(db.cfg, "razor_secret", "fixture")
    calls = []

    async def gateway(method, path, **kwargs):
        calls.append((method, path, kwargs))
        if path == "orders":
            return {"id": "order_demo", **kwargs["json"]}
        if path.endswith("refund"):
            return {
                "id": "rfnd_demo",
                "status": "pending",
                "amount": 123,
                "currency": "INR",
                "payment_id": "pay_example",
            }
        return {
            "id": "pay_example",
            "order_id": "order_demo",
            "status": "captured",
            "currency": "INR",
            "amount": 1234,
        }

    monkeypatch.setattr(payments, "gateway", gateway)
    o = SimpleNamespace(id=1, total=Decimal("12.34"))
    adapter = payments.provider()
    p = SimpleNamespace(gateway=await adapter.create(o), reference="pay_example")
    assert calls[0][2]["json"]["amount"] == 1234
    proof = payments.Proof(
        reference=p.reference,
        signature=hmac.digest(b"fixture", b"order_demo|pay_example", "sha256").hex(),
    )
    assert await adapter.verify(o, p, proof) == "pay_example"
    with pytest.raises(HTTPException):
        await adapter.verify(o, p, payments.Proof(reference="pay_example"))
    o.total = Decimal("12.33")
    with pytest.raises(HTTPException):
        await adapter.verify(o, p, proof)
    assert await adapter.refund(p, SimpleNamespace(id=1, amount=Decimal("1.23"))) == (
        "pending",
        "rfnd_demo",
    )
    assert calls[-1][2]["json"]["amount"] == 123
    o.total = Decimal("12.34")

    async def inconsistent(*args, **kwargs):
        return dict(
            id="pay_wrong",
            order_id=p.gateway,
            status="captured",
            amount=1234,
            currency="INR",
        )

    monkeypatch.setattr(payments, "gateway", inconsistent)
    with pytest.raises(HTTPException, match="Payment reference mismatch"):
        await adapter.verify(o, p, proof)
    with pytest.raises(HTTPException, match="Invalid gateway order"):
        await adapter.create(o)
    with pytest.raises(HTTPException, match="Invalid gateway refund"):
        await adapter.refund(p, SimpleNamespace(id=2, amount=Decimal("1.23")))


def test_mail_transport(monkeypatch):
    for name in ["SMTP_USER", "SMTP_PASSWORD", "SMTP_HOST", "MAIL_FROM"]:
        monkeypatch.setenv(name, "local@example.com")
    sent = []

    class Mail:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def starttls(self, context):
            assert context.check_hostname
            sent.append("tls")

        def login(self, *args):
            sent.append("login")

        def send_message(self, msg):
            sent.append(msg)

    monkeypatch.setattr(workers.smtplib, "SMTP", Mail)
    workers.email("buyer@example.com", "verify", "demo")
    assert sent[:2] == ["tls", "login"]
    assert sent[-1]["To"] == "buyer@example.com" and "demo" in sent[-1].get_content()


def test_no_production_mock(monkeypatch):
    monkeypatch.setattr(db, "local", False)
    monkeypatch.setattr(db.cfg, "razor_key", "")
    with pytest.raises(HTTPException):
        payments.provider()
