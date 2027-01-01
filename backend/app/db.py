from secrets import token_urlsafe

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    Table,
    Text,
    UniqueConstraint,
    func,
    select,
    text,
)
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import Mapped, registry


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str = "postgresql+asyncpg://market:localmarket@127.0.0.1:55432/market"
    secret: str = token_urlsafe(48)
    environment: str = "development"
    redis_url: str = ""
    broker_url: str = "amqp://market:localqueue@rabbit//"
    tax_rate: str = "0"
    razor_key: str = ""
    razor_secret: str = ""
    webhook_secret: str = ""
    storage_endpoint: str = ""
    storage_key: str = ""
    storage_secret: str = ""
    bucket: str = "morrow"
    region: str = "us-east-1"


cfg = Settings()
local = cfg.environment in ("development", "test")
if not local and (
    "secret" not in cfg.model_fields_set or len(cfg.secret) < 32 or not cfg.redis_url
):
    raise RuntimeError("Set SECRET and REDIS_URL")


def validate_razorpay(settings: Settings) -> bool:
    values = (settings.razor_key, settings.razor_secret, settings.webhook_secret)
    if not any(values):
        return False
    if not all(
        v and v == v.strip() and v.isascii() and v.isprintable() for v in values
    ):
        raise RuntimeError("Set RAZOR_KEY, RAZOR_SECRET and WEBHOOK_SECRET together")
    if not settings.razor_key.removeprefix(
        "rzp_test_"
    ).isalnum() or not settings.razor_key.startswith("rzp_test_"):
        raise RuntimeError("Razorpay test keys only")
    if len(set(values)) != 3:
        raise RuntimeError("Use separate Razorpay credentials and webhook secret")
    return True


validate_razorpay(cfg)
engine = create_async_engine(cfg.database_url, pool_pre_ping=True)
Session = async_sessionmaker(engine, expire_on_commit=False)


async def session():
    async with Session.begin() as s:
        yield s


mapper = registry()
metadata = mapper.metadata


def table(name, *cols):
    return Table(
        name,
        metadata,
        Column("id", Integer, primary_key=True),
        Column(
            "created",
            DateTime(timezone=True),
            server_default=func.now(),
            nullable=False,
        ),
        *cols,
    )


def field(key, kind=Text, *args, **kwargs):
    return Column(key, kind, *args, nullable=False, **kwargs)


def fk(name, target=None, optional=False):
    return Column(
        name,
        Integer,
        ForeignKey((target or name + "s") + ".id", ondelete="RESTRICT"),
        nullable=optional,
        index=True,
    )


def money(key):
    return field(key, Numeric(14, 2), CheckConstraint(key + ">=0"))


def unique(*keys):
    return UniqueConstraint(*keys)


def state(default):
    return field("status", server_default=default, index=True)


def named(name, *cols):
    return table(name, field("name", unique=True), *cols)


users = table(
    "users",
    field("email", unique=True),
    field("password"),
    Column("mobile", Text),
    Column("gender", Text),
    field("name"),
    field("active", Boolean, server_default="true"),
    field("verified", Boolean, server_default="false"),
)


@mapper.mapped
class User:
    __table__ = users
    id: Mapped[int]
    email: Mapped[str]
    password: Mapped[str]
    active: Mapped[bool]
    verified: Mapped[bool]


roles = named("roles")
permissions = named("permissions")
grants = table(
    "role_permissions", fk("role"), fk("permission"), unique("role", "permission")
)
members = table("user_roles", fk("user"), fk("role"), unique("user", "role"))
tokens = table(
    "refresh_tokens",
    fk("user"),
    field("digest", unique=True),
    field("family", index=True),
    field("expires", DateTime(timezone=True)),
    state("active"),
)
addresses = table("addresses", fk("user"), field("address"), Column("details", JSON))
sellers = named("sellers", fk("user"), unique("user"), state("pending"))
categories = named("categories", fk("parent", "categories", True))
brands = named("brands")
products = table(
    "products",
    fk("seller"),
    fk("category", "categories"),
    fk("brand"),
    field("title"),
    field("description"),
    field("specs", JSON),
    state("pending"),
)
Index(
    "product_search",
    func.to_tsvector(text("'simple'::regconfig"), products.c.title),
    postgresql_using="gin",
)
variants = table("variants", fk("product"), field("sku", unique=True), field("label"))
images = table("images", fk("product"), field("url"))
listings = table(
    "listings",
    fk("variant"),
    fk("seller"),
    money("price"),
    money("mrp"),
    CheckConstraint("mrp>=price AND price>0"),
    unique("variant", "seller"),
)
inventory = table(
    "inventory",
    fk("listing"),
    unique("listing"),
    field("available", Integer),
    field("reserved", Integer, server_default="0"),
    field("version", Integer, server_default="1"),
    CheckConstraint("available>=0 and reserved>=0"),
)


def basket(name):
    return table(name, fk("user", "users", True), field("owner", unique=True))


carts = basket("carts")
wishes = basket("wishlists")


def quantity():
    return field("qty", Integer, CheckConstraint("qty>0"))


cart = table(
    "cart_items", fk("cart"), fk("listing"), quantity(), unique("cart", "listing")
)
wish = table(
    "wishlist_items", fk("wishlist"), fk("listing"), unique("wishlist", "listing")
)
coupons = table(
    "coupons",
    field("code", unique=True),
    field("percent", Integer, CheckConstraint("percent between 1 and 99")),
    field("expires", DateTime(timezone=True)),
)
orders = table(
    "orders",
    fk("user"),
    field("address"),
    money("total"),
    field("breakdown", JSON),
    state("PENDING_PAYMENT"),
    field("expires", DateTime(timezone=True)),
)
Index("user_history", orders.c.user, orders.c.id)


def order_ref():
    return fk("order_id", "orders")


keys = table(
    "idempotency_keys",
    fk("user"),
    field("key"),
    order_ref(),
    field("request"),
    unique("user", "key"),
)
uses = table(
    "coupon_usages", fk("coupon"), fk("user"), order_ref(), unique("coupon", "user")
)
items = table(
    "order_items",
    order_ref(),
    fk("listing"),
    fk("seller"),
    field("store"),
    field("title"),
    money("price"),
    quantity(),
    unique("order_id", "listing"),
)
history = table("order_status_history", order_ref(), field("status"))
reservations = table(
    "stock_reservations",
    order_ref(),
    fk("listing"),
    quantity(),
    state("held"),
    unique("order_id", "listing"),
)
moves = table(
    "stock_movements",
    fk("listing"),
    fk("order_id", "orders", True),
    field("delta", Integer),
    field("reason"),
)
payments = table(
    "payments",
    order_ref(),
    unique("order_id"),
    Column("gateway", Text, unique=True),
    Column("reference", Text, unique=True),
    state("pending"),
)
attempts = table("payment_attempts", fk("payment"), field("status"), field("reference"))
refunds = table(
    "refunds",
    fk("payment"),
    money("amount"),
    state("requested"),
    fk("item", "order_items", True),
    Column("units", Integer),
    field("restock", Boolean, server_default="false"),
    Column("provider_id", Text, unique=True),
    CheckConstraint(
        "(item IS NULL AND units IS NULL) OR (item IS NOT NULL AND units IS NOT NULL AND units>0)",
        name="return_quantity",
    ),
)
invoices = table("invoices", order_ref(), unique("order_id"), field("content"))
webhooks = table("webhook_events", field("event", unique=True), field("kind"))
reviews = table(
    "reviews",
    fk("user"),
    fk("product"),
    field("rating", Integer, CheckConstraint("rating between 1 and 5")),
    field("body"),
    unique("user", "product"),
)
shipments = table(
    "shipments",
    order_ref(),
    fk("seller"),
    state("CONFIRMED"),
    field("tracking", server_default=""),
    unique("order_id", "seller"),
)
notes = table("notifications", fk("user"), field("message"))
audit = table("audit_logs", fk("user"), field("action"))
events = table(
    "outbox_events",
    fk("user"),
    field("message"),
    state("pending"),
    field("failures", Integer, server_default="0"),
)
settlements = table(
    "seller_settlements",
    fk("seller"),
    order_ref(),
    money("amount"),
    state("pending"),
    unique("seller", "order_id"),
)


async def rows(s, q):
    return (await s.execute(q)).mappings().all()


async def one(s, q):
    return (await s.execute(q)).mappings().first()


async def add(s, t, **data):
    return await s.scalar(t.insert().values(**data).returning(t.c.id))


async def lookup(s, t, id, lock=False):
    q = select(t).where(t.c.id == id)
    return await one(s, q.with_for_update() if lock else q)
