import { Reviews, Score } from "./Reviews";
import { useEffect, useRef, useState } from "react";
import { MarketHeader, Promotions, Categories, Photo } from "./Market";
import Footer from "./Footer";
import {
  Link,
  Routes,
  Route,
  useNavigate,
  useSearchParams,
  useParams,
} from "react-router-dom";
import { useSelector } from "react-redux";
import { useData, useResource } from "./service";
import { lazy, Suspense } from "react";
import { About, Contact } from "./Storefront";
import {
  Heart,
  Plus,
  Trash2,
  Bookmark,
  Zap,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
import {
  api,
  query,
  useMe,
  write,
  notify,
  money,
  type Product,
} from "./service";
const Account = lazy(() => import("./Account"));
const ForgotPassword = lazy(() =>
  import("./Account").then((m) => ({ default: m.ForgotPassword })),
);

type Basket = {
  lines: Product[];
  total: string;
  discount: string;
  shipping: string;
  tax: string;
  subtotal: string;
};
function useBag() {
  return useData<Basket>("/cart");
}
function quantity(id: number, qty: number) {
  return write("/cart/" + id, { qty }, "put");
}
function Buy({ item }: { item: Product }) {
  const bag = useBag();
  const count = bag?.lines.find((x) => x.id === item.id)?.qty || 0;
  return (
    <button
      className="buy"
      aria-label={"Add " + item.title}
      disabled={!item.available || count >= item.available}
      onClick={async () => {
        await quantity(item.id, count + 1);
        notify("Added to bag");
      }}
    >
      <Plus size={19} />
    </button>
  );
}
function Card({ item }: { item: Product }) {
  const me = useMe(),
    nav = useNavigate();
  const saved = useData<Product[]>("/wishlist", !!me)?.some(
    (x) => x.id === item.id,
  );
  return (
    <article>
      <Link
        to={"/product/" + item.product + "?offer=" + item.id}
        className={"image tone" + (item.product % 4)}
      >
        <Photo src={item.image} alt={item.title} />
      </Link>
      <button
        aria-label="Save item"
        className="heart"
        onClick={() =>
          me
            ? write("/wishlist/" + item.id + "?save=" + !saved, {}, "put")
            : nav("/account")
        }
      >
        <Heart size={18} fill={saved ? "coral" : "none"} />
      </button>
      <div className="flex justify-between items-end gap-2 mt-4">
        <div>
          <small>{item.store}</small>
          <Score item={item} />
          <h3>{item.title}</h3>
          <b>{money(item.price)}</b> <del>{money(item.mrp)}</del>
        </div>
        <Buy item={item} />
      </div>
      {!item.available && <small>Sold out</small>}
    </article>
  );
}
function Grid({ items }: { items?: Product[] }) {
  return !items ? (
    <p>Loading goods…</p>
  ) : items.length ? (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-10">
      {items.map((item) => (
        <Card key={item.id} item={item} />
      ))}
    </div>
  ) : (
    <p>
      No items here yet. <Link to="/">Explore the collection →</Link>
    </p>
  );
}
function Retry({ label, retry }: { label: string; retry: () => void }) {
  return (
    <section className="panel" role="alert">
      <h2>Could not load {label}</h2>
      <p>Check your connection and try again.</p>
      <button className="primary" onClick={retry}>
        Try again
      </button>
      <Link to="/">Back to shop</Link>
    </section>
  );
}
function Shop() {
  const categories =
    useData<{ id: number; name: string; parent: number | null }[]>(
      "/categories",
    );
  const [params, set] = useSearchParams();
  const q = params.get("q") || "",
    category = params.get("category") || "",
    sort = params.get("sort") || "new",
    maximum = params.get("maximum") || "",
    page = Number(params.get("page") || 0);
  const filtersNow = { q, category, sort, ...(maximum ? { maximum } : {}) };
  const feed = useResource<Product[]>(
    "/products?" +
      new URLSearchParams({
        ...filtersNow,
        limit: "40",
        offset: String(page * 40),
      }),
  );
  if (feed.isError)
    return <Retry label="the collection" retry={() => feed.refetch()} />;
  const result = feed.data;
  const items =
    sort === "new"
      ? result?.filter(
          (x, i) => result.findIndex((y) => y.product === x.product) === i,
        )
      : result;
  return (
    <>
      <Categories
        selected={category}
        query={q}
        maximum={maximum}
        choose={(value) => set({ ...filtersNow, q: "", category: value })}
      />
      {!category && !q && !page && !maximum && (
        <Promotions items={items || []} />
      )}
      <div className="row my-7 shop-tools">
        <h2>
          {q ? "Results for “" + q + "”" : category || "Shop the collection"}
        </h2>
        <select
          aria-label="Product category"
          value={category}
          onChange={(e) => set({ ...filtersNow, category: e.target.value })}
        >
          <option value="">All categories</option>
          {categories?.map((c) => (
            <option key={c.id} value={c.name}>
              {c.parent
                ? categories.find((p) => p.id === c.parent)?.name + " / "
                : ""}
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Maximum price"
          value={maximum}
          onChange={(e) =>
            set({
              q,
              category,
              sort,
              ...(e.target.value ? { maximum: e.target.value } : {}),
            })
          }
        >
          <option value="">All prices</option>
          {[1000, 2000, 3000, 5000].map((price) => (
            <option value={price} key={price}>
              Up to {money(price)}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort"
          value={sort}
          onChange={(e) => set({ ...filtersNow, sort: e.target.value })}
        >
          <option value="new">Featured</option>
          <option value="low">Price ↑</option>
          <option value="high">Price ↓</option>
        </select>
      </div>
      {(category || maximum || q) && (
        <div className="row mb-5">
          <span aria-live="polite">
            {items?.length ?? 0} results on this page
          </span>
          <Link className="underline" to="/">
            Reset filters
          </Link>
        </div>
      )}
      <Grid items={items} />
      <div className="row my-8">
        {page > 0 && (
          <button
            onClick={() => set({ ...filtersNow, page: String(page - 1) })}
          >
            Previous
          </button>
        )}
        {result?.length === 40 && (
          <button
            onClick={() => set({ ...filtersNow, page: String(page + 1) })}
          >
            Next
          </button>
        )}
      </div>
    </>
  );
}
function ProductShelf({ title, items }: { title: string; items: Product[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  useEffect(() => {
    const el = track.current!;
    const update = () =>
      setEdges({
        start: el.scrollLeft <= 1,
        end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1,
      });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener("scroll", update);
    update();
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, [items.length]);
  function move(direction: number) {
    const el = track.current!;
    el.scrollBy({
      left: direction * el.clientWidth * 0.85,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <section className="shelf" aria-label={title}>
      <div>
        <h2>{title}</h2>
        {!(edges.start && edges.end) && (
          <>
            <button
              aria-label={"Previous " + title}
              disabled={edges.start}
              onClick={() => move(-1)}
            >
              <ArrowLeft size={18} />
            </button>
            <button
              aria-label={"Next " + title}
              disabled={edges.end}
              onClick={() => move(1)}
            >
              <ArrowRight size={18} />
            </button>
          </>
        )}
      </div>
      <div className="shelf-track" ref={track}>
        {items.map((p) => (
          <Link key={p.product} to={productLink(p)}>
            <div className="shelf-photo">
              <Photo src={p.image} alt="" />
              <Score item={p} />
            </div>
            <strong>{p.title}</strong>
            {percentOff(p) > 0 && <em>{percentOff(p)}% OFF</em>}
            {percentOff(p) > 0 && <del>{money(p.mrp)}</del>}{" "}
            <b>{money(p.price)}</b>
          </Link>
        ))}
      </div>
    </section>
  );
}
function Recommendations({
  item,
  historyKey,
}: {
  item: Product;
  historyKey: string;
}) {
  const catalog = useResource<Product[]>("/products?limit=100");
  if (catalog.isError)
    return <Retry label="recommendations" retry={() => catalog.refetch()} />;
  if (!catalog.data) return <p role="status">Loading recommendations…</p>;
  const unique = new Map<number, Product>();
  for (const p of catalog.data) {
    if (p.product === item.product) continue;
    const old = unique.get(p.product);
    if (!old || (p.available > 0 && (!old.available || +p.price < +old.price)))
      unique.set(p.product, p);
  }
  const recent = (sessionStorage.getItem(historyKey) || "")
    .split(",")
    .map((id) => unique.get(Number(id)))
    .filter((x): x is Product => !!x)
    .slice(0, 10);
  const rank = (x: Product) =>
    x.category === item.category ? 0 : x.store === item.store ? 1 : 2;
  const similar = [...unique.values()]
    .filter((x) => x.available > 0)
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        Math.abs(a.price - item.price) - Math.abs(b.price - item.price),
    )
    .slice(0, 10);
  return (
    <>
      {!!similar.length && (
        <ProductShelf title="Similar Products" items={similar} />
      )}
      {!!recent.length && (
        <ProductShelf title="Recently Viewed" items={recent} />
      )}
    </>
  );
}
function Detail() {
  const { id } = useParams(),
    [params] = useSearchParams();
  const product = useResource<{
    offers: Product[];
    images: { url: string }[];
    reviews: { rating: number; body: string }[];
  }>("/products/" + id);
  const viewer = useMe()?.id;
  const historyKey = "viewed-" + (viewer ?? "guest");
  const nav = useNavigate();
  const bag = useBag();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);
  const viewed = product.data?.offers[0]?.product;
  useEffect(() => {
    if (!viewed) return;
    const previous = (sessionStorage.getItem(historyKey) || "")
      .split(",")
      .filter(Boolean);
    sessionStorage.setItem(
      historyKey,
      [...new Set([String(viewed), ...previous])].slice(0, 11).join(","),
    );
  }, [historyKey, viewed]);
  if (product.isError)
    return <Retry label="this product" retry={() => product.refetch()} />;
  const data = product.data;
  const item =
    data?.offers.find((x) => x.id === Number(params.get("offer"))) ||
    data?.offers[0];
  if (!item) return <p>Looking up product…</p>;
  return (
    <div className="product-page">
      <div className="product-path">
        <Link to="/">Home</Link> /{" "}
        <Link to={"/?category=" + encodeURIComponent(item.category)}>
          {item.category}
        </Link>{" "}
        / {item.title}
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        <div>
          {(data?.images.length ? data.images : [{ url: "/art/6.svg" }]).map(
            (x) => (
              <div className="image w-full" key={x.url}>
                <Photo src={x.url} alt={item.title} />
              </div>
            ),
          )}
        </div>
        <section>
          <small>
            {item.store} · {item.label}
          </small>
          <h2>{item.title}</h2>
          <Score item={item} />
          <div className="item-price">
            {percentOff(item) > 0 && (
              <>
                <span className="saving">↓{percentOff(item)}%</span>{" "}
                <del>{money(item.mrp)}</del>{" "}
              </>
            )}
            <b>{money(item.price)}</b>
          </div>
          <details open>
            <summary>All details</summary>
            <p>{item.description}</p>
          </details>
          {data?.offers.map((x) => (
            <div className="line" key={x.id}>
              <div>
                {x.store} · {x.label}
                <p>{x.available} in stock</p>
              </div>
              <b>{money(x.price)}</b>
              <Buy item={x} />
            </div>
          ))}
          <Reviews
            key={item.product}
            item={item}
            reviews={data?.reviews ?? []}
          />
          <div className="product-actions">
            {bag?.lines.some((x) => x.id === item.id) ? (
              <Link to="/bag">View bag</Link>
            ) : (
              <button
                disabled={busy || !item.available || !bag}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await quantity(item.id, 1);
                    notify("Added to bag");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Add to cart
              </button>
            )}
            <button
              disabled={busy || !item.available || !bag}
              onClick={async () => {
                setBusy(true);
                try {
                  if (!bag?.lines.some((x) => x.id === item.id))
                    await quantity(item.id, 1);
                  nav("/bag?listing=" + item.id);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Buy now
            </button>
          </div>
        </section>
      </div>
      <Recommendations key={item.product} item={item} historyKey={historyKey} />
    </div>
  );
}
function deliveryAddress(value: string) {
  const pin = sessionStorage.getItem("deliveryPin");
  return pin && !/[0-9]{6}/.test(value) ? value.trim() + ", " + pin : value;
}
const percentOff = (x: Product) =>
  Number(x.mrp) > 0
    ? Math.floor(100 * (1 - Number(x.price) / Number(x.mrp)))
    : 0;
const productLink = (x: Product) => "/product/" + x.product + "?offer=" + x.id;
function OfferZone() {
  const feed = useResource<Product[]>("/products?limit=100");
  if (feed.isError) return <Retry label="deals" retry={() => feed.refetch()} />;
  if (!feed.data) return <p role="status">Loading deals...</p>;
  const deals = feed.data
    .filter((x) => x.available > 0 && percentOff(x) > 0)
    .sort((a, b) => percentOff(b) - percentOff(a))
    .filter(
      (x, i, list) => list.findIndex((y) => y.product === x.product) === i,
    )
    .slice(0, 9);
  return (
    <section className="zone">
      <div>
        <h1>Top Deals</h1>
        {deals.length} {deals.length === 1 ? "Item" : "Items"}
      </div>
      <div className="tiles">
        {deals.map((x) => (
          <Link key={x.id} to={productLink(x)}>
            <Photo src={x.image} alt="" />
            <strong>{x.title}</strong>
            <Score item={x} />
            <span>
              {money(x.price)} &middot; {percentOff(x)}% off
            </span>
            {x.category} &middot; {x.store}
          </Link>
        ))}
      </div>
      {!deals.length && <Link to="/">Browse all products</Link>}
    </section>
  );
}
function Bag() {
  const [params, change] = useSearchParams();
  const listing = Number(params.get("listing")) || undefined;
  const filters = new URLSearchParams();
  if (listing) filters.set("listing", String(listing));
  const me = useMe(),
    nav = useNavigate(),
    [code, set] = useState(""),
    [address, choose] = useState(0),
    [key] = useState(() => crypto.randomUUID());
  const addresses = useData<{ id: number; address: string }[]>(
    "/addresses",
    !!me,
  );
  if (code) filters.set("code", code);
  const basket = useResource<Basket>(
    "/cart" + (filters.size ? "?" + filters : ""),
  );
  const back = <button onClick={() => change({})}>View full cart</button>;
  if (listing && basket.data?.lines.length === 0)
    return <p>Item unavailable. {back}</p>;
  if (basket.isError)
    return <Retry label="your bag" retry={() => basket.refetch()} />;
  const bag = basket.data;
  if (!bag) return <p role="status">Loading bag...</p>;
  if (!bag?.lines.length)
    return (
      <p>
        Your bag is empty. <Link to="/">Shop now →</Link>
      </p>
    );
  const markdown = bag.lines.reduce(
    (sum, x) => sum + Math.max(0, Number(x.mrp) - Number(x.price)) * x.qty,
    0,
  );
  const savings = markdown + Number(bag.discount);
  return (
    <section className="cart-page">
      <div>
        <div className="delivery">
          <div className="between">
            <strong>
              {listing ? "Buying one item" : "From Saved Addresses"}
            </strong>
            {listing ? (
              back
            ) : (
              <button
                onClick={() =>
                  document.getElementById("delivery-location")?.click()
                }
              >
                {sessionStorage.getItem("deliveryPin") ||
                  "Enter Delivery Pincode"}
              </button>
            )}
          </div>
          {me ? (
            <>
              <select
                aria-label="Delivery address"
                value={address}
                onChange={(e) => choose(+e.target.value)}
              >
                <option value="0">New delivery address</option>
                {addresses?.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.address}
                  </option>
                ))}
              </select>
              {!address && (
                <input
                  form="checkout"
                  required
                  minLength={8}
                  name="address"
                  placeholder="Full delivery address and PIN"
                />
              )}
            </>
          ) : null}
        </div>
        {bag.lines.map((x) => (
          <article key={x.id}>
            <div className="item-body">
              <div>
                <Photo src={x.image} alt="" />
                <select
                  aria-label={"Quantity for " + x.title}
                  value={x.qty}
                  onChange={(e) => quantity(x.id, Number(e.target.value))}
                >
                  {Array.from(
                    { length: Math.max(x.qty, Math.min(99, x.available)) },
                    (_, i) => (
                      <option key={i} value={i + 1}>
                        Qty: {i + 1}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div>
                <Link to={productLink(x)}>{x.title}</Link>
                <small>
                  {x.label} &middot; {x.store}
                </small>
                <Score item={x} />
                <div className="item-price">
                  {percentOff(x) > 0 && (
                    <>
                      <span className="saving">&darr;{percentOff(x)}%</span>{" "}
                      <del>{money(x.mrp)}</del>{" "}
                    </>
                  )}
                  <b>{money(x.price)}</b>
                </div>
                <small>
                  {x.available >= x.qty ? "In stock" : "Insufficient stock"}
                </small>
              </div>
            </div>
            <div className="actions">
              <button
                onClick={async () => {
                  if (!me) {
                    notify("Sign in to save items to your wishlist");
                    nav("/account");
                    return;
                  }
                  await write("/wishlist/" + x.id + "?save=true", {}, "put");
                  await quantity(x.id, 0);
                  notify("Saved to wishlist");
                }}
              >
                <Bookmark />
                Save for later
              </button>
              <button onClick={() => quantity(x.id, 0)}>
                <Trash2 />
                Remove
              </button>
              {listing ? (
                back
              ) : (
                <button
                  onClick={() => {
                    change({ listing: String(x.id) });
                    window.scrollTo(0, 0);
                  }}
                >
                  <Zap />
                  Buy this now
                </button>
              )}
            </div>
          </article>
        ))}
        {!listing && (
          <button
            onClick={async () => {
              if (window.confirm("Remove all items from your bag?")) {
                await write("/cart", {}, "delete");
                set("");
              }
            }}
          >
            Clear bag
          </button>
        )}
      </div>
      <div className="summary">
        <h2>Price Details</h2>
        <div className="receipt">
          <div className="between">
            Price before discounts<span>{money(+bag.subtotal + markdown)}</span>
          </div>
          <details>
            <summary className="between">
              Fees &#8964;<span>{money(+bag.shipping + +bag.tax)}</span>
            </summary>
            Shipping {money(bag.shipping)} &middot; Tax {money(bag.tax)}
          </details>
          <details>
            <summary className="between">
              Discounts &#8964;<span className="saving">-{money(savings)}</span>
            </summary>
            Products {money(markdown)} &middot; Coupon {money(bag.discount)}
          </details>
          <form
            className="row"
            onSubmit={async (e) => {
              e.preventDefault();
              const value = String(new FormData(e.currentTarget).get("coupon"))
                .trim()
                .toUpperCase();
              try {
                await api.get("/cart", { params: { code: value, listing } });
                set(value);
              } catch {
                return;
              }
            }}
          >
            <input
              name="coupon"
              placeholder="Coupon code"
              aria-label="Coupon code"
              required
              maxLength={25}
            />
            <button>Apply</button>
          </form>
          {code && (
            <div className="row">
              <span role="status">{code} applied</span>
              <button onClick={() => set("")}>Remove coupon</button>
            </div>
          )}

          <strong className="between">
            Total Amount<span>{money(bag.total)}</span>
          </strong>
          {savings > 0 && (
            <p className="saving">You save {money(savings)} on this order</p>
          )}
        </div>
        <div className="secure">
          <ShieldCheck /> Review your total before proceeding to payment.
        </div>
        <div className="place">
          {me ? (
            <form
              id="checkout"
              onSubmit={async (e) => {
                e.preventDefault();
                const addr =
                  address ||
                  (
                    await write("/addresses", {
                      address: deliveryAddress(
                        String(new FormData(e.currentTarget).get("address")),
                      ),
                    })
                  ).id;
                choose(addr);
                await write(
                  "/orders",
                  { address: addr, code, listing },
                  "post",
                  {
                    "Idempotency-Key": key,
                  },
                );
                nav("/orders");
              }}
            >
              <button className="primary">
                Place order · {money(bag.total)}
              </button>
            </form>
          ) : (
            <Link className="primary" to="/account" state={{ listing }}>
              Sign in to checkout
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
async function pay(id: number) {
  const start = (await api.post("/payments/" + id + "/start")).data;
  async function verify(reference = "", signature = "") {
    const result = await write("/payments/" + id + "/verify", {
      reference,
      signature,
    });
    notify(
      result.status === "late_capture"
        ? "Reservation ended. Refund queued."
        : "Payment confirmed",
    );
  }
  if (!start.key) return verify();
  const sdk = window as unknown as {
    Razorpay?: new (options: unknown) => { open: () => void };
  };
  if (!sdk.Razorpay) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      const timeout = window.setTimeout(
        () => script.onerror?.(new Event("error")),
        15000,
      );
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => {
        clearTimeout(timeout);
        resolve();
      };
      script.onerror = () => {
        clearTimeout(timeout);
        script.remove();
        reject(new Error("Checkout unavailable"));
      };
      document.body.append(script);
    });
  }
  await new Promise<void>((resolve, reject) => {
    if (!sdk.Razorpay) return reject(new Error("Checkout unavailable"));
    let verifying = false;
    new sdk.Razorpay({
      ...start,
      modal: {
        ondismiss: () => {
          if (verifying) return;
          notify("Checkout closed. Check payment activity before retrying.");
          void query.invalidateQueries();
          resolve();
        },
      },
      handler: async (r: Record<string, string>) => {
        if (verifying) return;
        verifying = true;
        try {
          await verify(r.razorpay_payment_id, r.razorpay_signature);
        } catch {
          notify(
            "Payment confirmation pending. Check payment activity before retrying.",
          );
          void query.invalidateQueries();
        } finally {
          resolve();
        }
      },
    }).open();
  });
}
function PaymentActivity({ id }: { id: number }) {
  const [open, setOpen] = useState(false);
  const activity = useResource<{
    status: string;
    attempts: { id: number; status: string; created: string }[];
    refunds: { id: number; status: string; amount: string }[];
  }>("/payments/" + id, open);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Payment activity</summary>
      {open &&
        (activity.isError ? (
          <Retry label="payment activity" retry={() => activity.refetch()} />
        ) : activity.data ? (
          <>
            <p role="status">Payment status: {activity.data.status}</p>
            {activity.data.attempts.map((a) => (
              <p key={a.id}>
                {new Date(a.created).toLocaleString()} · {a.status}
              </p>
            ))}
            {activity.data.refunds.map((r) => (
              <p key={r.id}>
                Refund {money(r.amount)} · {r.status}
              </p>
            ))}
            <button
              disabled={activity.isFetching}
              onClick={() => query.invalidateQueries()}
            >
              Refresh payment status
            </button>
          </>
        ) : (
          <p role="status">Checking payment…</p>
        ))}
    </details>
  );
}
type OrderData = {
  created: string;
  id: number;
  status: string;
  total: number;
  address: string;
  order_items: Product[];
  shipments: { tracking: string; status: string }[];
  payments: { status: string }[];
  order_status_history: { id: number; status: string; created: string }[];
};
function Order({ o }: { o: OrderData }) {
  const id = o.id;
  const [paying, setPaying] = useState(false);
  return (
    <section className="panel order-card">
      <div className="order-summary">
        <div>
          {o.order_items.map((x) => (
            <Link
              key={x.id}
              className="ordered-product"
              to={"/product/" + x.product}
            >
              <div>{x.image && <Photo src={x.image} alt="" />}</div>
              <div>
                {x.title}
                <small>
                  {x.store} · Qty {x.qty}
                </small>
              </div>
            </Link>
          ))}
        </div>
        <b>{money(o.total)}</b>
        <div>
          <h3 className={"status-" + o.status}>
            #{id} · {o.status.replaceAll("_", " ")}
          </h3>
          <small>
            Ordered{" "}
            {new Date(o.created).toLocaleDateString("en-IN", {
              dateStyle: "medium",
            })}
          </small>
          {o.status === "DELIVERED" &&
            o.order_items.map((x) => (
              <Link
                className="review-link"
                key={x.id}
                to={"/product/" + x.product}
              >
                ★ Rate &amp; Review {x.title}
              </Link>
            ))}
        </div>
      </div>
      <div className="order-actions">
        <details>
          <summary>Delivery details</summary>
          <p>{o.address}</p>
          {o.shipments.map((x, i) => (
            <p key={i}>
              {x.status} {x.tracking}
            </p>
          ))}
        </details>
        {o.status === "PENDING_PAYMENT" && (
          <button
            className="primary"
            disabled={paying}
            onClick={async () => {
              setPaying(true);
              try {
                await pay(id);
              } catch {
                notify(
                  "Checkout unavailable. Check payment activity before retrying.",
                );
              } finally {
                setPaying(false);
              }
            }}
          >
            {paying ? "Opening checkout…" : "Pay in test mode"}
          </button>
        )}
        {["PENDING_PAYMENT", "CONFIRMED"].includes(o.status) && (
          <button
            disabled={paying}
            onClick={() => write("/orders/" + id + "/cancel")}
          >
            Cancel order
          </button>
        )}
        {o.status === "DELIVERED" && (
          <details>
            <summary>Return or refund</summary>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const params = new URLSearchParams({
                  amount: String(f.get("amount")),
                });
                if (f.get("item")) {
                  params.set("item", String(f.get("item")));
                  params.set("units", String(f.get("units")));
                }
                await write("/refunds/" + id + "?" + params);
              }}
            >
              <select aria-label="Return item" name="item">
                <option value="">Order adjustment</option>
                {o.order_items.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                  </option>
                ))}
              </select>
              <label>
                Returned units
                <input
                  type="number"
                  name="units"
                  min={1}
                  defaultValue={1}
                  required
                />
              </label>
              <label>
                Refund in INR
                <input
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={o.total}
                  defaultValue={o.total}
                  required
                />
              </label>
              <button>Request return</button>
            </form>
          </details>
        )}
        <details>
          <summary>Order timeline</summary>
          {o.order_status_history.map((x) => (
            <p key={x.id}>
              {x.status} {new Date(x.created).toLocaleString()}
            </p>
          ))}
        </details>
        <PaymentActivity id={id} />
        {o.payments[0].status === "paid" && (
          <button
            onClick={async () => {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(
                new Blob([(await api.get("/orders/" + id + "/invoice")).data]),
              );
              a.download = "invoice-" + id + ".txt";
              a.click();
              URL.revokeObjectURL(a.href);
            }}
          >
            Download invoice
          </button>
        )}
      </div>
    </section>
  );
}
const orderFilters = [
  ["On the way", "CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY"],
  ["Delivered", "DELIVERED"],
  ["Cancelled", "CANCELLED"],
  [
    "Returns & refunds",
    "RETURN_REQUESTED",
    "REFUND_PENDING",
    "REFUNDED",
    "PARTIALLY_REFUNDED",
    "REFUND_FAILED",
  ],
  ["Awaiting payment", "PENDING_PAYMENT"],
  ["Expired", "EXPIRED"],
];
function OrderRoute() {
  const me = useMe();
  return me ? (
    <Orders />
  ) : (
    <Suspense>
      <Account />
    </Suspense>
  );
}
function Orders() {
  const [params, update] = useSearchParams();
  const selected = params.getAll("filter");
  const period = params.get("period") || "";
  const q = params.get("q") || "";
  const [year] = useState(() => new Date().getUTCFullYear());
  const request = new URLSearchParams({
    expand: "true",
    before: params.get("before") || "2147483647",
    q,
    period,
  });
  for (const [label, ...codes] of orderFilters)
    if (selected.includes(label))
      codes.forEach((c) => request.append("status", c));
  const page = useResource<OrderData[]>("/orders?" + request);
  const orders = page.data || [];
  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete("before");
    if (key === "filter") {
      if (selected.includes(value)) next.delete(key, value);
      else next.append(key, value);
    } else if (value) next.set(key, value);
    else next.delete(key);
    update(next);
  }
  return (
    <div className="order-page">
      <div className="crumbs">
        <Link to="/">Home</Link> › <Link to="/account">My Account</Link> › My
        Orders
      </div>
      <div className="order-layout">
        <section className="order-filters">
          <div className="row">
            <h2>Filters</h2>
            <button onClick={() => update({})}>Clear all</button>
          </div>
          <fieldset>
            <legend>Order status</legend>
            {orderFilters.map(([label]) => (
              <label key={label}>
                <input
                  type="checkbox"
                  checked={selected.includes(label)}
                  onChange={() => change("filter", label)}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Order time</legend>
            {[
              ["", "All time"],
              ["recent", "Last 30 days"],
              ...[year, year - 1, year - 2].map((n) => [String(n), String(n)]),
              ["older", "Older"],
            ].map(([v, label]) => (
              <label key={v}>
                <input
                  type="radio"
                  name="period"
                  checked={period === v}
                  onChange={() => change("period", v)}
                />
                {label}
              </label>
            ))}
          </fieldset>
        </section>
        <div className="order-main">
          <form
            className="order-search"
            key={params.toString()}
            onSubmit={(e) => {
              e.preventDefault();
              change(
                "q",
                String(new FormData(e.currentTarget).get("search")).trim(),
              );
            }}
          >
            <input
              type="search"
              aria-label="Search orders"
              name="search"
              placeholder="Search your orders here"
              maxLength={100}
              defaultValue={q}
            />
            <button className="blue-action">Search Orders</button>
          </form>
          <h2>My Orders</h2>
          {page.isError ? (
            <Retry label="orders" retry={() => page.refetch()} />
          ) : page.isPending ? (
            <p role="status">Loading orders...</p>
          ) : orders.length ? (
            orders.map((o) => <Order key={o.id} o={o} />)
          ) : (
            <p role="status">
              {params.size
                ? "No orders match these filters."
                : "No orders yet."}
            </p>
          )}
          <div className="row">
            {params.has("before") && (
              <button onClick={() => change("before", "")}>
                Latest orders
              </button>
            )}
            {orders.length === 50 && (
              <button onClick={() => change("before", String(orders[49].id))}>
                Older orders
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
export default function App() {
  const [pin, setPin] = useState(
    () => sessionStorage.getItem("deliveryPin") || "",
  );
  const me = useMe();
  const bag = useBag(),
    message = useSelector((x: { message: string }) => x.message);
  return (
    <>
      <a className="skip" href="#content">
        Skip to shopping
      </a>
      <MarketHeader
        pin={pin}
        setPin={setPin}
        count={bag?.lines.reduce((a, x) => a + x.qty, 0) || 0}
      />
      <main id="content" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Shop />} />
          <Route
            path="/forgot-password"
            element={
              <Suspense fallback={<p>Loading…</p>}>
                <ForgotPassword />
              </Suspense>
            }
          />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route
            path="/signup"
            element={
              <Suspense fallback={<p>Loading…</p>}>
                <Account />
              </Suspense>
            }
          />
          <Route
            path="/account/*"
            element={
              <Suspense fallback={<p>Loading account…</p>}>
                <Account />
              </Suspense>
            }
          />
          <Route path="/product/:id" element={<Detail />} />
          <Route path="/offer-zone" element={<OfferZone />} />
          <Route path="/bag" element={<Bag />} />
          <Route
            path="/saved"
            element={
              <Suspense>
                <Account />
              </Suspense>
            }
          />
          <Route path="/orders" element={<OrderRoute />} />
        </Routes>
      </main>
      <Footer signedIn={!!me} />
      {message && <aside role="status">{message}</aside>}
    </>
  );
}
