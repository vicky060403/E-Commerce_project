import asyncio
from datetime import timedelta

from sqlalchemy import select

from app import db as d
from app.auth import now, pw


async def expand_catalog(s):
    if not d.local:
        return
    existing = set(await s.scalars(select(d.variants.c.sku)))
    sellers = dict((await s.execute(select(d.sellers.c.name, d.sellers.c.id))).all())
    brands = dict((await s.execute(select(d.brands.c.name, d.brands.c.id))).all())
    categories = dict(
        (await s.execute(select(d.categories.c.name, d.categories.c.id))).all()
    )
    for i, (title, category, price, shade, description) in enumerate(
        [
            (
                "Bloom Buds",
                "Audio",
                2490,
                "Rose",
                "Pocket-sized wireless earbuds with a matching rounded charging case.",
            ),
            (
                "Dune Vase",
                "Home",
                980,
                "Terracotta",
                "A sculptural ceramic vase with a narrow neck for a single stem.",
            ),
            (
                "Ridge Weekender",
                "Carry",
                3290,
                "Pine",
                "A roomy travel bag with twin handles and a wide zip opening.",
            ),
            (
                "Pixel Keyboard",
                "Tech",
                2790,
                "Periwinkle",
                "A compact wireless keyboard with rounded keys and a contrasting space bar.",
            ),
            (
                "Wave Radio",
                "Audio",
                1890,
                "Honey",
                "A tabletop radio with a tactile tuning dial and fabric speaker grille.",
            ),
            (
                "Ripple Clock",
                "Home",
                1290,
                "Mint",
                "A quiet wall clock with bold hour markers and a coral second hand.",
            ),
            (
                "Trail Flask",
                "Carry",
                890,
                "Ocean",
                "A reusable steel bottle with a loop cap for day trips.",
            ),
            (
                "Glide Mouse",
                "Tech",
                1490,
                "Lilac",
                "A curved wireless mouse with a soft grip and central scroll wheel.",
            ),
            (
                "Solo Microphone",
                "Audio",
                3990,
                "Slate",
                "A desktop microphone with a pivoting stand for calls and recordings.",
            ),
            (
                "Ember Kettle",
                "Home",
                2190,
                "Paprika",
                "A rounded stovetop kettle with a high arch handle and pouring spout.",
            ),
            (
                "Fold Wallet",
                "Carry",
                790,
                "Caramel",
                "A slim folding wallet with stitched edges and a snap closure.",
            ),
            (
                "Frame Mini",
                "Tech",
                4590,
                "Glacier",
                "A small digital photo frame with a freestanding tabletop base.",
            ),
        ],
        start=8,
    ):
        name = ("Studio Fern", "North Works")[i % 2]
        sku = f"M-{i}"
        if (
            sku in existing
            or name not in sellers
            or name not in brands
            or category not in categories
        ):
            continue
        product = await d.add(
            s,
            d.products,
            title=title,
            category=categories[category],
            seller=sellers[name],
            brand=brands[name],
            description=description,
            status="approved",
            specs={"Finish": shade},
        )
        await d.add(s, d.images, product=product, url=f"/art/{i}.svg")
        variant = await d.add(s, d.variants, product=product, sku=sku, label=shade)
        listing = await d.add(
            s,
            d.listings,
            seller=sellers[name],
            variant=variant,
            price=price,
            mrp=price + 400,
        )
        await d.add(s, d.inventory, listing=listing, available=12)


async def seed(s):
    if await s.scalar(select(d.roles.c.id)):
        await expand_catalog(s)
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
    await expand_catalog(s)
    await d.add(
        s, d.coupons, code="HELLO10", percent=10, expires=now() + timedelta(days=365)
    )


async def main():
    async with d.Session.begin() as s:
        await seed(s)
    await d.engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
