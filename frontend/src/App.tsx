import { useState } from "react";
import Footer from "./Footer";
import {
  Link,
  NavLink,
  useLocation,
  Routes,
  Route,
  useNavigate,
  useSearchParams,
  useParams,
} from "react-router-dom";
import { useSelector } from "react-redux";
import { useData, useResource } from "./service";
import { lazy, Suspense } from "react";
import { About, Contact, Spotlight } from "./Storefront";
import {
  Heart,
  ShoppingBag,
  Search,
  UserRound,
  Plus,
  Minus,
  ArrowRight,
  AudioLines,
  Lamp,
  Backpack,
  Watch,
  LayoutGrid,
  Sun,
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
const filters = [
  ["All goods", LayoutGrid],
  ["Audio", AudioLines],
  ["Home", Lamp],
  ["Carry", Backpack],
  ["Tech", Watch],
] as const;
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
        <img src={item.image || "/art/6.svg"} alt={item.title} />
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
          <small>
            {item.store}{" "}
            {item.rating ? " · ★ " + Number(item.rating).toFixed(1) : ""}
          </small>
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
  const [params, set] = useSearchParams();
  const q = params.get("q") || "",
    category = params.get("category") || "",
    sort = params.get("sort") || "new",
    maximum = params.get("maximum") || "",
    page = Number(params.get("page") || 0);
  const filtersNow = { q, category, sort, ...(maximum ? { maximum } : {}) };
  const feed = useResource<Product[]>(
    "/products?" +
      new URLSearchParams({ ...filtersNow, offset: String(page * 24) }),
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
      {!category && !q && !page && !maximum && <Spotlight />}
      <div className="row my-7 shop-tools">
        <h2>
          {q ? "Results for “" + q + "”" : category || "Shop the collection"}
        </h2>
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
      <div className="flex gap-2 mb-6 flex-wrap categories">
        {filters.map(([label, Icon], i) => (
          <button
            className={
              "pill " + (category === (i ? label : "") ? "chosen" : "")
            }
            key={label}
            aria-pressed={category === (i ? label : "")}
            onClick={() => set({ ...filtersNow, category: i ? label : "" })}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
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
        {result?.length === 24 && (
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
function Detail() {
  const { id } = useParams(),
    [params] = useSearchParams();
  const product = useResource<{
    offers: Product[];
    images: { url: string }[];
    reviews: { rating: number; body: string }[];
  }>("/products/" + id);
  if (product.isError)
    return <Retry label="this product" retry={() => product.refetch()} />;
  const data = product.data;
  const item =
    data?.offers.find((x) => x.id === Number(params.get("offer"))) ||
    data?.offers[0];
  if (!item) return <p>Looking up product…</p>;
  return (
    <div className="grid md:grid-cols-2 gap-10">
      <div>
        {(data?.images.length ? data.images : [{ url: "/art/6.svg" }]).map(
          (x) => (
            <img
              className="image w-full"
              src={x.url}
              key={x.url}
              alt={item.title}
            />
          ),
        )}
      </div>
      <section>
        <small>{item.category}</small>
        <h2>{item.title}</h2>
        <p>{item.description}</p>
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
        <Link className="primary" to="/bag">
          View bag <ArrowRight size={18} />
        </Link>
        <h3 className="mt-8">Reviews</h3>
        {data?.reviews.map((x, i) => (
          <p key={i}>
            ★ {x.rating} · {x.body}
          </p>
        ))}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            await write("/reviews/" + id, Object.fromEntries(f));
            notify("Review saved");
          }}
        >
          <input name="body" placeholder="Review a delivered item" required />
          <input name="rating" type="number" min="1" max="5" defaultValue="5" />
          <button>Submit review</button>
        </form>
      </section>
    </div>
  );
}
function Bag() {
  const me = useMe(),
    nav = useNavigate(),
    [code, set] = useState(""),
    [address, choose] = useState(0),
    [key] = useState(() => crypto.randomUUID());
  const addresses = useData<{ id: number; address: string }[]>(
    "/addresses",
    !!me,
  );
  const basket = useResource<Basket>(
    "/cart" + (code ? "?code=" + encodeURIComponent(code) : ""),
  );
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
  return (
    <section className="panel">
      <div className="row">
        <h2>Shopping bag</h2>
        <button
          onClick={async () => {
            if (!window.confirm("Remove all items from your bag?")) return;
            await write("/cart", {}, "delete");
            set("");
          }}
        >
          Clear bag
        </button>
      </div>
      {bag.lines.map((x) => (
        <div key={x.id} className="line">
          <img src={x.image || "/art/6.svg"} width="72" alt="" />
          <div className="flex-1">
            {x.title}
            <small className="block">{money(x.price)}</small>
          </div>
          <button
            aria-label="Decrease"
            onClick={() => quantity(x.id, x.qty - 1)}
          >
            <Minus size={16} />
          </button>
          {x.qty}
          <button
            aria-label="Increase"
            onClick={() => quantity(x.id, x.qty + 1)}
          >
            <Plus size={16} />
          </button>
        </div>
      ))}
      <form
        className="row"
        onSubmit={async (e) => {
          e.preventDefault();
          const value = String(new FormData(e.currentTarget).get("coupon"))
            .trim()
            .toUpperCase();
          try {
            await api.get("/cart", { params: { code: value } });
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
      {(["subtotal", "discount", "shipping", "tax", "total"] as const).map(
        (k) => (
          <div key={k} className="row capitalize">
            <span>{k}</span>
            <b>{money(bag[k])}</b>
          </div>
        ),
      )}
      {me ? (
        <>
          <select value={address} onChange={(e) => choose(+e.target.value)}>
            <option value="0">New delivery address</option>
            {addresses?.map((x) => (
              <option key={x.id} value={x.id}>
                {x.address}
              </option>
            ))}
          </select>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const addr =
                address ||
                (
                  await write("/addresses", {
                    address: new FormData(e.currentTarget).get("address"),
                  })
                ).id;
              choose(addr);
              await write("/orders", { address: addr, code }, "post", {
                "Idempotency-Key": key,
              });
              nav("/orders");
            }}
          >
            {!address && (
              <input
                required
                minLength={8}
                name="address"
                placeholder="Full delivery address and PIN"
              />
            )}
            <button className="primary">
              Place order · {money(bag.total)}
            </button>
          </form>
        </>
      ) : (
        <Link className="primary" to="/account">
          Sign in to checkout
        </Link>
      )}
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
    <section className="panel">
      <h3>
        #{id} · {o.status.replaceAll("_", " ")}
      </h3>
      <p>{o.address}</p>
      {o.order_items.map((x) => (
        <div key={x.id}>
          {x.qty} × {x.title} · {x.store}
        </div>
      ))}
      <b>{money(o.total)}</b>
      {o.shipments.map((x, i) => (
        <p key={i}>
          {x.status} {x.tracking}
        </p>
      ))}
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
    </section>
  );
}
function Orders() {
  const [before, setBefore] = useState(2147483647);
  const page = useResource<OrderData[]>("/orders?expand=true&before=" + before);
  if (page.isError)
    return <Retry label="orders" retry={() => page.refetch()} />;
  if (page.isPending) return <p role="status">Loading orders...</p>;
  const orders = page.data;
  return (
    <>
      <h2>Orders</h2>
      {before !== 2147483647 && (
        <button onClick={() => setBefore(2147483647)}>Latest orders</button>
      )}
      {orders?.length === 50 && (
        <button onClick={() => setBefore(orders[49].id)}>Older orders</button>
      )}
      {orders?.length ? (
        orders.map((o) => <Order key={o.id} o={o} />)
      ) : (
        <p>No orders yet.</p>
      )}
    </>
  );
}
function Saved() {
  const saved = useResource<Product[]>("/wishlist");
  if (saved.isError)
    return <Retry label="saved items" retry={() => saved.refetch()} />;
  return (
    <>
      <h2 className="mb-6">Saved items</h2>
      <Grid items={saved.data} />
    </>
  );
}
export default function App() {
  const location = useLocation();
  const me = useMe(),
    bag = useBag(),
    nav = useNavigate(),
    message = useSelector((x: { message: string }) => x.message);
  return (
    <>
      <a className="skip" href="#content">
        Skip to shopping
      </a>
      <header>
        <nav>
          <Link to="/" className="logo">
            <Sun size={32} strokeWidth={3} />
            morrow
          </Link>
          <div className="navlinks">
            <NavLink to="/">Home</NavLink>
            <NavLink to="/about">About Us</NavLink>
            <NavLink to="/contact">Contact Us</NavLink>
          </div>
          <form
            key={location.search}
            className="search"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              nav(
                "/?q=" +
                  encodeURIComponent(
                    String(new FormData(e.currentTarget).get("q")),
                  ),
              );
            }}
          >
            <Search size={20} />
            <input
              aria-label="Search everyday goods"
              autoComplete="off"
              type="search"
              maxLength={100}
              placeholder="Search everyday goods"
              name="q"
              defaultValue={new URLSearchParams(location.search).get("q") || ""}
            />
          </form>
          <Link aria-label="Account" to="/account">
            <UserRound />
            <span>{me?.name || "Sign in"}</span>
          </Link>
          {!me && (
            <NavLink to="/signup" className="signup">
              Sign up
            </NavLink>
          )}
          <Link aria-label="Wishlist" to={me ? "/saved" : "/account"}>
            <Heart />
          </Link>
          <Link aria-label="Bag" to="/bag">
            <ShoppingBag />
            <b>{bag?.lines.reduce((a, x) => a + x.qty, 0) || 0}</b>
          </Link>
        </nav>
      </header>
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
            path="/account"
            element={
              <Suspense fallback={<p>Loading account…</p>}>
                <Account />
              </Suspense>
            }
          />
          <Route path="/product/:id" element={<Detail />} />
          <Route path="/bag" element={<Bag />} />
          <Route path="/saved" element={<Saved />} />
          <Route path="/orders" element={<Orders />} />
        </Routes>
      </main>
      <Footer signedIn={!!me} />
      {message && <aside role="status">{message}</aside>}
    </>
  );
}
