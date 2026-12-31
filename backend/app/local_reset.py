"""Retrieve a local password reset token without writing it to server logs."""

import asyncio
import sys

from sqlalchemy import select

from app import db as d
from app.auth import stamp


async def main():
    if (
        d.cfg.environment != "development"
        or not sys.stdin.isatty()
        or not sys.stdout.isatty()
    ):
        raise SystemExit("An interactive development terminal is required.")
    if "secret" not in d.cfg.model_fields_set:
        raise SystemExit("Use the same private SECRET as the development API.")
    email = input("Local account email: ").strip().lower()
    async with d.Session() as s:
        user = await d.one(s, select(d.users).filter_by(email=email, active=True))
        if user:
            print(stamp(user, "reset"))
        else:
            print("No active development account found.")
    await d.engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
