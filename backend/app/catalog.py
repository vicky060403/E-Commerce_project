from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Body, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, literal, select, text, update

from app import accounts
from app import db as d
from app.auth import DB, UID, allowed, check

api = APIRouter()
p, v, listing_col, i, b, c, a = (
    d.products.c,
    d.variants.c,
    d.listings.c,
    d.inventory.c,
    d.brands.c,
    d.categories.c,
    d.sellers.c,
)


def offers():
    photo = (
        select(d.images.c.url)
        .where(d.images.c.product == p.id)
        .order_by(d.images.c.id)
        .limit(1)
        .scalar_subquery()
    )
    rating = (
        select(func.avg(d.reviews.c.rating))
        .where(d.reviews.c.product == p.id)
        .scalar_subquery()
    )
    return select(
        listing_col.id,
        listing_col.price,
        listing_col.mrp,
        v.product,
        v.label,
        v.sku,
        v.id.label("variant"),
        p.title,
        p.description,
        p.specs,
        c.name.label("category"),
        b.name.label("brand"),
        a.name.label("store"),
        i.available,
        i.version,
        photo.label("image"),
        rating.label("rating"),
        select(func.count())
        .select_from(d.reviews)
        .where(d.reviews.c.product == p.id)
        .scalar_subquery()
        .label("review_count"),
        literal(d.local).label("demo_catalog"),
    ).where(
        listing_col.variant == v.id,
        v.product == p.id,
        p.brand == b.id,
        p.category == c.id,
        listing_col.seller == a.id,
        i.listing == listing_col.id,
        a.status == "approved",
        p.status == "approved",
    )


@api.get("/products")
async def products(
    s: DB,
    q: str = Query("", max_length=100),
    category: str = "",
    brand: str = "",
    sort: str = Query("new", pattern="^(new|low|high)$"),
    offset: int = Query(0, ge=0),
    limit: int = Query(24, ge=1, le=100),
    after: int = 0,
    maximum: Decimal | None = None,
):
    stmt = offers().where(listing_col.id > after)
    if q:
        stmt = stmt.where(
            func.to_tsvector(text("'simple'::regconfig"), p.title).bool_op("@@")(
                func.plainto_tsquery("simple", q)
            )
            | p.title.icontains(q, autoescape=True)
        )
    if category:
        tree = (
            select(c.id).where(c.name == category).cte("category_tree", recursive=True)
        )
        tree = tree.union(select(c.id).where(c.parent == tree.c.id))
        stmt = stmt.where(p.category.in_(select(tree.c.id)))
    if brand:
        stmt = stmt.where(b.name == brand)
    if maximum is not None:
        stmt = stmt.where(listing_col.price <= maximum)
    return await d.rows(
        s,
        stmt.order_by(
            {
                "low": listing_col.price,
                "high": listing_col.price.desc(),
                "new": listing_col.id,
            }[sort],
            listing_col.id,
        )
        .offset(offset)
        .limit(limit),
    )


@api.get("/products/{id}")
async def detail(id: int, s: DB):
    data = await d.rows(s, offers().where(p.id == id))
    check(data, "Product missing", 404)
    return dict(
        offers=data,
        images=await d.rows(s, select(d.images).filter_by(product=id)),
        reviews=await d.rows(
            s,
            select(d.reviews.c.body, d.reviews.c.rating).where(
                d.reviews.c.product == id
            ),
        ),
    )


@api.get("/categories")
async def categories(s: DB):
    return await d.rows(s, select(d.categories).order_by(c.name))


class Category(BaseModel, str_strip_whitespace=True):
    name: str = Field(min_length=2, max_length=80)
    parent: int | None = Field(None, gt=0)


@api.post("/categories", status_code=201)
async def add_category(data: Category, s: DB, uid: UID):
    check(await allowed(s, uid, "moderate"))
    if data.parent:
        check(await d.lookup(s, d.categories, data.parent), "Unknown parent", 422)
    return {"id": await d.add(s, d.categories, **data.model_dump())}


@api.get("/brands")
async def brands(s: DB):
    return await d.rows(s, select(d.brands))


@api.post("/sellers")
async def apply(
    s: DB,
    uid: UID,
    name: Annotated[str, Body(embed=True, min_length=2, max_length=100)],
):
    return {"id": await d.add(s, d.sellers, user=uid, name=name)}


async def seller(s, uid):
    store = await d.one(s, select(d.sellers).filter_by(user=uid, status="approved"))
    check(store, "Approved seller required")
    return store.id


class Offer(BaseModel):
    price: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    mrp: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    stock: int = Field(ge=0, le=1000000)


class Product(BaseModel):
    title: str = Field(min_length=2, max_length=150)
    description: str = Field(max_length=3000)
    category: int
    brand: int
    specs: dict[str, str] = {}


class Variant(Offer):
    sku: str = Field(min_length=1, max_length=100)
    label: str = Field(max_length=100)


class Create(Product, Variant):
    pass


async def listing(s, store, variant, data):
    id = await d.add(
        s, d.listings, seller=store, variant=variant, price=data.price, mrp=data.mrp
    )
    await d.add(s, d.inventory, listing=id, available=data.stock)
    await d.add(s, d.moves, listing=id, delta=data.stock, reason="initial")
    return {"listing": id}


@api.post("/listings/{variant}")
async def list_existing(s: DB, uid: UID, variant: int, data: Offer):
    return await listing(s, await seller(s, uid), variant, data)


async def owned(s, uid, id):
    store = await seller(s, uid)
    product = await d.lookup(s, d.products, id, True)
    check(product and product.seller == store and product.status != "deleted")
    return store


@api.post("/products/{id}/variants")
async def variant(id: int, s: DB, uid: UID, data: Variant):
    store = await owned(s, uid, id)
    return await listing(
        s,
        store,
        await d.add(s, d.variants, product=id, sku=data.sku, label=data.label),
        data,
    )


@api.post("/products", status_code=201)
async def create(s: DB, uid: UID, data: Create):
    id = await d.add(
        s,
        d.products,
        seller=await seller(s, uid),
        **data.model_dump(include=set(Product.model_fields)),
    )
    return {"id": id, **await variant(id, s, uid, data)}


@api.put("/products/{id}")
async def edit(id: int, s: DB, uid: UID, data: Product):
    await owned(s, uid, id)
    await s.execute(
        update(d.products)
        .where(p.id == id)
        .values(status="pending", **data.model_dump())
    )
    return {"id": id}


@api.delete("/products/{id}")
async def delete(id: int, s: DB, uid: UID):
    await owned(s, uid, id)
    await s.execute(update(d.products).where(p.id == id).values(status="deleted"))
    return {"id": id}


@api.get("/inventory")
async def inventory(s: DB, uid: UID):
    return await d.rows(
        s,
        select(
            listing_col.id,
            listing_col.price,
            listing_col.mrp,
            i.available,
            i.reserved,
            i.version,
            p.id.label("product"),
            p.description,
            p.specs,
            p.category,
            p.brand,
            (p.seller == listing_col.seller).label("owned"),
            p.title,
            p.status,
        ).where(
            listing_col.seller == await seller(s, uid),
            i.listing == listing_col.id,
            listing_col.variant == v.id,
            v.product == p.id,
        ),
    )


class Revision(Offer):
    version: int


@api.put("/inventory/{id}")
async def adjust(id: int, data: Revision, s: DB, uid: UID):
    store = await seller(s, uid)
    check(
        await s.scalar(
            select(listing_col.id)
            .where(listing_col.id == id, listing_col.seller == store)
            .with_for_update()
        )
    )
    stock = await d.one(s, select(d.inventory).filter_by(listing=id).with_for_update())
    check(stock.version == data.version, "Stock changed", 409)
    await s.execute(
        update(d.inventory)
        .where(i.listing == id)
        .values(available=data.stock, version=i.version + 1)
    )
    await s.execute(
        update(d.listings)
        .where(listing_col.id == id)
        .values(price=data.price, mrp=data.mrp)
    )
    await d.add(
        s, d.moves, listing=id, delta=data.stock - stock.available, reason="adjust"
    )
    return {"version": data.version + 1}


@api.get("/admin")
async def pending(s: DB, uid: UID):
    check(await allowed(s, uid, "moderate"))
    return {
        t.name: await d.rows(s, select(t).filter_by(status="pending"))
        for t in (d.products, d.sellers)
    }


@api.patch("/admin/{resource}/{id}")
async def moderate(resource: str, id: int, s: DB, uid: UID, approve: bool = True):
    check(await allowed(s, uid, "moderate"))
    if resource == "users":
        if not await accounts.set_active(s, uid, id, approve):
            return {"changed": False}
    else:
        t = {"products": d.products, "sellers": d.sellers}.get(resource)
        if t is None:
            raise HTTPException(404)
        entity = await d.lookup(s, t, id, True)
        check(entity and entity.status != "deleted")
        await s.execute(
            update(t)
            .filter_by(id=id)
            .values(status="approved" if approve else "rejected")
        )
        if resource == "sellers" and approve:
            from sqlalchemy.dialects.postgresql import insert

            await s.execute(
                insert(d.members)
                .values(
                    user=entity.user,
                    role=await s.scalar(select(d.roles.c.id).filter_by(name="seller")),
                )
                .on_conflict_do_nothing()
            )
    await d.add(s, d.audit, user=uid, action=f"{resource}/{id}/{approve}")
    return {"ok": True}


@api.post("/reviews/{id}")
async def review(
    id: int,
    s: DB,
    uid: UID,
    rating: Annotated[int, Body(ge=1, le=5)],
    body: Annotated[str, Body(max_length=2000)],
):
    body = body.strip()
    check(body, "Review text is required", 422)
    check(
        await s.scalar(
            select(v.id).where(
                v.product == id,
                listing_col.variant == v.id,
                d.items.c.listing == listing_col.id,
                d.items.c.order_id == d.orders.c.id,
                d.orders.c.user == uid,
                d.orders.c.status == "DELIVERED",
            )
        )
    )
    return {
        "id": await d.add(s, d.reviews, user=uid, product=id, rating=rating, body=body)
    }
