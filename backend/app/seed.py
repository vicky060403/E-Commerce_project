import asyncio
from datetime import timedelta

from sqlalchemy import select

from app import db as d
from app.auth import now, pw


async def seed(s):
    if await s.scalar(select(d.roles.c.id)):
        return
    for role in ("customer", "seller", "admin", "super"):
        await d.add(s, d.roles, name=role)
    for perm in ("moderate", "accounts"):
        pid = await d.add(s, d.permissions, name=perm)
        for role_id in [3, 4] if perm == "moderate" else [4]:
            await d.add(s, d.grants, role=role_id, permission=pid)
    if not d.local:
        return
    for i, name in enumerate(["Studio Fern", "North Works", "Admin", "Buyer"]):
        uid = await d.add(
            s,
            d.users,
            email=["fern", "north", "admin", "buyer"][i] + "@morrow.example.com",
            name=name,
            password=pw.hash("MorrowDemo42!"),
            verified=True,
        )
        await d.add(s, d.members, user=uid, role=[2, 2, 4, 1][i])
        if i < 2:
            await d.add(s, d.sellers, user=uid, name=name, status="approved")
            await d.add(s, d.brands, name=name)
    for cat in ["Audio", "Home", "Carry", "Tech"]:
        await d.add(s, d.categories, name=cat)
    for i, (title, category, price, shade) in enumerate(
        [
            ("Arc Studio Headphones", 1, 3499, "Apricot"),
            ("Halo Table Lamp", 2, 1890, "Sage"),
            ("Field Daypack", 3, 2290, "Ochre"),
            ("Orbit Watch", 4, 4290, "Mist"),
            ("Pebble Speaker", 1, 1599, "Lilac"),
            ("Loop Stoneware Mug", 2, 690, "Clay"),
            ("Market Tote", 3, 1190, "Leaf"),
            ("Dot Camera", 4, 7999, "Sky"),
        ]
    ):
        seller = i % 2 + 1
        p = await d.add(
            s,
            d.products,
            title=title,
            description="A considered everyday essential from our independent design collection.",
            category=category,
            brand=seller,
            seller=seller,
            status="approved",
            specs={"Finish": shade},
        )
        await d.add(s, d.images, product=p, url=f"/art/{i}.svg")
        v = await d.add(s, d.variants, product=p, sku=f"M-{i}", label=shade)
        for vendor in [1, 2] if not i else [seller]:
            listing_col = await d.add(
                s,
                d.listings,
                seller=vendor,
                variant=v,
                price=price + 100 * (vendor - seller),
                mrp=price + 700,
            )
            await d.add(s, d.inventory, listing=listing_col, available=12)
    await d.add(
        s, d.coupons, code="HELLO10", percent=10, expires=now() + timedelta(days=365)
    )


async def main():
    async with d.Session.begin() as s:
        await seed(s)
    await d.engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
