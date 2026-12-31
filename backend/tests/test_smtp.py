"""Exercise email delivery entirely on loopback with a private trust root."""

import asyncio
import ssl
from email import policy
from email.parser import BytesParser

import pytest
import trustme
from aiosmtpd.smtp import SMTP
from sqlalchemy import select
from test_market import client
from test_market import market as fixture

from app import db as d
from app import workers

market = fixture


class Inbox:
    def __init__(self):
        self.messages = []

    async def handle_DATA(self, server, session, envelope):
        assert session.ssl and session.authenticated
        self.messages.append(
            BytesParser(policy=policy.default).parsebytes(envelope.content)
        )
        return "250 OK"


@pytest.mark.asyncio
async def test_verification_reset_over_tls(market, tmp_path, monkeypatch):
    ca = trustme.CA()
    cert = ca.issue_cert("127.0.0.1")
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    cert.configure_cert(context)
    path = tmp_path / "ca.pem"
    ca.cert_pem.write_to_path(path)
    inbox = Inbox()

    def factory():
        return SMTP(
            inbox,
            tls_context=context,
            require_starttls=True,
            auth_required=True,
            auth_callback=lambda method, login, password: (
                login == b"local" and password == b"test"
            ),
        )

    server = await asyncio.get_running_loop().create_server(factory, "127.0.0.1", 0)
    async with server, client() as c:
        for name, value in {
            "SMTP_HOST": "127.0.0.1",
            "SMTP_PORT": str(server.sockets[0].getsockname()[1]),
            "SMTP_USER": "local",
            "SMTP_PASSWORD": "test",
            "MAIL_FROM": "test@example.com",
            "SSL_CERT_FILE": str(path),
        }.items():
            monkeypatch.setenv(name, value)
        monkeypatch.setattr(d, "local", False)
        data = dict(name="Mail", email="inbox@example.com", password="example-password")
        for kind, route in [("verify", "register"), ("reset", "forgot")]:
            response = await c.post("auth/" + route, json=data)
            assert response.json() == {"accepted": True}
            async with d.Session() as s:
                eid = await s.scalar(select(d.events.c.id).filter_by(status="pending"))
            await workers.dispatch(eid)
            await workers.dispatch(eid)
            assert len(inbox.messages) == 1
            msg = inbox.messages.pop()
            assert msg["To"] == data["email"] and kind in msg["Subject"]
            token = msg.get_content().strip().splitlines()[-1]
            body = {"token": token}
            if kind == "reset":
                data["password"] = "different-password"
                body["password"] = data["password"]
            assert (await c.post("auth/" + kind, json=body)).is_success
            assert (await c.post("auth/login", json=data)).is_success
