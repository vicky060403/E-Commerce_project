import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

import jwt
from fastapi import APIRouter, Body, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pwdlib import PasswordHash
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app import db as d

api = APIRouter()
# The browser can use a new token as soon as it sees response headers.
# Finish the transaction before sending any part of the response.
DB = Annotated[AsyncSession, Depends(d.session, scope="function")]
pw = PasswordHash.recommended()


def check(ok, message="Forbidden", code=403):
    if not ok:
        raise HTTPException(code, message)


def now():
    return datetime.now(UTC)


def digest(raw):
    return hashlib.sha256(raw.encode()).hexdigest()


def encode(**data):
    return jwt.encode(data, d.cfg.secret, algorithm="HS256")


def decode(raw, kind):
    try:
        claims = jwt.decode(
            raw,
            d.cfg.secret,
            algorithms=["HS256"],
            options={"require": ["exp", "kind"]},
        )
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Expired or invalid token") from None
    check(claims["kind"] == kind, "Invalid token", 401)
    return claims


async def current(r: Request, s: DB):
    if not r.headers.get("authorization"):
        return None
    scheme, _, raw = r.headers["authorization"].partition(" ")
    check(scheme.lower() == "bearer" and raw, "Bearer token required", 401)
    c = decode(raw, "access")
    uid = await s.scalar(
        select(d.users.c.id)
        .join(d.tokens, d.tokens.c.user == d.users.c.id)
        .where(
            d.users.c.id == c["uid"],
            d.users.c.active,
            d.tokens.c.id == c["sid"],
            d.tokens.c.status == "active",
            d.tokens.c.expires > now(),
        )
    )
    check(uid, "Session ended", 401)
    return uid


async def required(uid=Depends(current)):
    check(uid, "Sign in required", 401)
    return uid


UID = Annotated[int, Depends(required)]


async def allowed(s, uid, action):
    m, g, p = d.members.c, d.grants.c, d.permissions.c
    return bool(
        await s.scalar(
            select(p.id).where(
                m.user == uid, m.role == g.role, g.permission == p.id, p.name == action
            )
        )
    )


class Login(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)


class Register(Login):
    name: str = Field(min_length=1, max_length=80)


class Reset(BaseModel):
    token: str
    password: str = Field(min_length=10, max_length=128)


def stamp(u, kind):
    return encode(
        kind=kind,
        uid=u.id,
        version=digest(u.password),
        exp=now() + timedelta(minutes=30),
    )


async def deliver(s, u, kind):
    raw = stamp(u, kind)
    if d.local:
        return {"development_token": raw}
    await d.add(s, d.events, user=u.id, message=f"email|{kind}|{raw}")
    return {"accepted": True}


@api.post("/auth/register", status_code=201)
async def register(body: Register, s: DB):
    uid = await d.add(
        s,
        d.users,
        email=body.email.lower(),
        name=body.name,
        password=await run_in_threadpool(pw.hash, body.password),
    )
    await d.add(
        s,
        d.members,
        user=uid,
        role=await s.scalar(select(d.roles.c.id).filter_by(name="customer")),
    )
    return await deliver(s, await d.lookup(s, d.users, uid), "verify")


async def validate(s, raw, kind):
    c = decode(raw, kind)
    u = await d.lookup(s, d.users, c["uid"], True)
    check(u and u.password and digest(u.password) == c["version"])
    return u


@api.post("/auth/verify")
async def verify(token: Annotated[str, Body(embed=True)], s: DB):
    u = await validate(s, token, "verify")
    await s.execute(update(d.users).filter_by(id=u.id).values(verified=True))
    return {"verified": True}


@api.post("/auth/forgot")
async def forgot(email: Annotated[EmailStr, Body(embed=True)], s: DB):
    u = await d.one(s, select(d.users).filter_by(email=email.lower()))
    if u and (not d.local or d.cfg.environment == "test"):
        return await deliver(s, u, "reset")
    if d.local:
        return {"accepted": True, "local": True}
    return {"accepted": True}


async def revoke(s, uid):
    await d.lookup(s, d.users, uid, True)
    await s.execute(update(d.tokens).filter_by(user=uid).values(status="revoked"))


async def replace(s, uid, password):
    await s.execute(
        update(d.users)
        .filter_by(id=uid)
        .values(password=await run_in_threadpool(pw.hash, password))
    )
    await revoke(s, uid)
    return {"changed": True}


@api.post("/auth/reset")
async def reset(body: Reset, s: DB):
    return await replace(s, (await validate(s, body.token, "reset")).id, body.password)


@api.post("/auth/change")
async def change(body: Reset, s: DB, uid: UID):
    u = await d.lookup(s, d.users, uid, True)
    check(await run_in_threadpool(pw.verify, body.token, u.password))
    return await replace(s, uid, body.password)


async def issue(s, res, u, family):
    raw = secrets.token_urlsafe(48)
    sid = await d.add(
        s,
        d.tokens,
        user=u.id,
        digest=digest(raw),
        family=family,
        expires=now() + timedelta(days=14),
    )
    res.set_cookie(
        "refresh",
        raw,
        max_age=1209600,
        httponly=True,
        secure=not d.local,
        samesite="strict",
        path="/api/v1/auth",
    )
    return {
        "access": encode(
            kind="access", uid=u.id, sid=sid, exp=now() + timedelta(minutes=15)
        )
    }


@api.post("/auth/login")
async def login(body: Login, s: DB, res: Response):
    u = await s.scalar(select(d.User).filter_by(email=body.email.lower()))
    check(
        u
        and u.active
        and await run_in_threadpool(pw.verify, body.password, u.password),
        "Invalid credentials",
        401,
    )
    if u is None or not u.verified:
        raise HTTPException(403, "Verify email first")
    locked = await d.lookup(s, d.users, u.id, True)
    check(locked.active and locked.password == u.password, "Credentials changed", 401)
    return await issue(s, res, locked, secrets.token_hex(20))


@api.post("/auth/refresh")
async def refresh(r: Request, res: Response, s: DB):
    raw = r.cookies.get("refresh")
    check(raw, "Sign in required", 401)
    token = await d.one(s, select(d.tokens).filter_by(digest=digest(raw)))
    check(token, "Sign in required", 401)
    u = await d.lookup(s, d.users, token.user, True)
    t = await d.lookup(s, d.tokens, token.id, True)
    check(t and t.expires > now(), "Sign in required", 401)
    if t.status != "active":
        await s.execute(
            update(d.tokens).filter_by(family=t.family).values(status="revoked")
        )
        return JSONResponse({"detail": "Session revoked"}, 401)
    check(u.active)
    await s.execute(update(d.tokens).filter_by(id=t.id).values(status="used"))
    return await issue(s, res, u, t.family)


@api.post("/auth/logout")
async def logout(s: DB, res: Response, uid: UID):
    await revoke(s, uid)
    res.delete_cookie("refresh", path="/api/v1/auth")
    return {"ok": True}


@api.get("/auth/sessions")
async def sessions(s: DB, uid: UID):
    t = d.tokens.c
    return await d.rows(
        s,
        select(t.id, t.created, t.expires)
        .filter_by(user=uid, status="active")
        .where(t.expires > now()),
    )


@api.delete("/auth/sessions/{id}")
async def end_session(id: int, s: DB, uid: UID):
    await d.lookup(s, d.users, uid, True)
    token = await d.lookup(s, d.tokens, id, True)
    check(token and token.user == uid)
    await s.execute(
        update(d.tokens)
        .filter_by(user=uid, family=token.family)
        .values(status="revoked")
    )
    return {"ok": True}


@api.get("/users/me")
async def profile(s: DB, uid: UID):
    u = await d.lookup(s, d.users, uid)
    return dict(
        id=uid,
        name=u.name,
        email=u.email,
        mobile=u.mobile,
        gender=u.gender,
        admin=await allowed(s, uid, "moderate"),
        manage_accounts=await allowed(s, uid, "accounts"),
        seller=await d.one(s, select(d.sellers).filter_by(user=uid)),
    )


class ProfileUpdate(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=80)
    mobile: str | None = Field(None, pattern=r"^\+?[0-9]{7,15}$")
    gender: Literal["Male", "Female", "Non-binary"] | None = None


@api.patch("/users/me")
async def edit(s: DB, uid: UID, body: ProfileUpdate):
    changes = body.model_dump(exclude_unset=True)
    check(changes, "No changes provided", 422)
    if "name" in changes:
        check(body.name and body.name.strip(), "Name is required", 422)
        changes["name"] = changes["name"].strip()
    await s.execute(update(d.users).filter_by(id=uid).values(**changes))
    return await profile(s, uid)


@api.get("/addresses")
async def addresses(s: DB, uid: UID):
    return await d.rows(
        s, select(d.addresses).filter_by(user=uid).order_by(d.addresses.c.id.desc())
    )


class DeliveryDetails(BaseModel, str_strip_whitespace=True, extra="forbid"):
    kind: Literal["Home", "Work", "Other"]
    recipient: str = Field(min_length=1, max_length=80)
    phone: str = Field(pattern=r"^[0-9]{10}$")
    street: str = Field(min_length=3, max_length=200)
    city: str = Field(min_length=1, max_length=60)
    state: str = Field(min_length=1, max_length=60)
    pin: str = Field(pattern=r"^[1-9][0-9]{5}$")

    def values(self):
        address = (
            f"{self.recipient}, {self.phone}, {self.street}, "
            f"{self.city}, {self.state} - {self.pin}"
        )
        return {"address": address, "details": self.model_dump()}


class CheckoutAddress(BaseModel, str_strip_whitespace=True, extra="forbid"):
    address: str = Field(min_length=8, max_length=500)

    def values(self):
        return {"address": self.address, "details": None}


@api.post("/addresses")
async def address(
    s: DB,
    uid: UID,
    data: DeliveryDetails | CheckoutAddress,
):
    return {"id": await d.add(s, d.addresses, user=uid, **data.values())}


@api.put("/addresses/{id}")
async def edit_address(
    id: int, data: DeliveryDetails | CheckoutAddress, s: DB, uid: UID
):
    changed = await s.scalar(
        update(d.addresses)
        .filter_by(id=id, user=uid)
        .values(**data.values())
        .returning(d.addresses.c.id)
    )
    check(changed, "Address not found", 404)
    return {"id": changed}


@api.delete("/addresses/{id}")
async def remove_address(id: int, s: DB, uid: UID):
    removed = await s.scalar(
        d.addresses.delete().filter_by(id=id, user=uid).returning(d.addresses.c.id)
    )
    check(removed, "Address not found", 404)
    return {"ok": True}
