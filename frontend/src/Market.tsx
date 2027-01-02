import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Shirt,
  Flower,
  Notebook,
  Sun,
  Moon,
  MapPin,
  Search,
  ShoppingCart,
  ChevronDown,
  CircleUserRound,
  Package,
  TicketPercent,
  Heart,
  LogOut,
  ChevronRight,
  ChevronLeft,
  ShoppingBag,
  Headphones,
  LampDesk,
  Backpack,
  Watch,
  Camera,
  Keyboard,
  Coffee,
  Speaker,
  Briefcase,
  ShoppingBasket,
  Tag,
  HelpCircle,
  House,
  Info,
  Mail,
  X,
  Plane,
} from "lucide-react";
import {
  api,
  access,
  query,
  useMe,
  useData,
  money,
  notify,
  type Product,
} from "./service";

export function Photo({ src, alt }: { src: string; alt: string }) {
  const match = src?.match(/^\/art\/(\d+)\.svg$/);
  const n = match ? Number(match[1]) : -1;
  if (n < 0 || n > 19) return <img src={src || "/art/6.svg"} alt={alt} />;
  return (
    <span
      className={n < 12 ? "product-photo" : "product-photo extras"}
      role={alt ? "img" : "presentation"}
      aria-label={alt || undefined}
      style={{
        backgroundPosition:
          ((n % 4) * 100) / 3 +
          "% " +
          (n < 12 ? Math.floor(n / 4) * 50 : n < 16 ? 0 : 100) +
          "%",
      }}
    />
  );
}

export function MarketHeader({
  count,
  pin,
  setPin,
}: {
  count: number;
  pin: string;
  setPin: (v: string) => void;
}) {
  const me = useMe(),
    nav = useNavigate(),
    location = useLocation();
  const [menu, setMenu] = useState("");
  const [dark, setDark] = useState(
    () => document.documentElement.dataset.theme === "dark",
  );
  function toggleTheme() {
    const theme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    setDark(!dark);
    try {
      localStorage.setItem("morrow-theme", theme);
    } catch {
      // Keep the toggle working when storage is unavailable.
    }
  }

  const dialog = useRef<HTMLDialogElement>(null);
  const [modal, setModal] = useState("");
  const discounts = useData<
    { code: string; percent: number; expires: string }[]
  >("/coupons", modal === "coupons");
  const open = (name: string) => {
    setModal(name);
    setMenu("");
    dialog.current?.showModal();
  };
  useEffect(() => {
    function away(e: Event) {
      if (!(e.target as Element).closest(".flyout,dialog")) setMenu("");
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") setMenu("");
    }
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, []);
  const close = () => setMenu("");
  const cart =
    location.pathname === "/bag" || location.pathname.startsWith("/product/");
  const account =
    location.pathname === "/offer-zone" ||
    (!!me &&
      (location.pathname.startsWith("/account") ||
        ["/orders", "/saved"].includes(location.pathname)));
  return (
    <header
      className={
        cart
          ? "market-head account-head cart-head"
          : account
            ? "market-head account-head"
            : "market-head"
      }
    >
      <nav aria-label="Store">
        <div className="mast">
          <button
            type="button"
            aria-label="Morrow dark mode"
            aria-pressed={dark}
            title={dark ? "Switch to light mode" : "Switch to dark mode"}
            className="brand-tab"
            onClick={toggleTheme}
          >
            {dark ? <Moon strokeWidth={3} /> : <Sun strokeWidth={3} />}
            Morrow
          </button>
          <Link className="home-link" to="/">
            Home
          </Link>
          <Link className="travel-tab" to="/?category=Carry">
            <Plane />
            Travel
          </Link>
          <Link className="info-link" to="/about">
            About Us
          </Link>
          <Link className="info-link" to="/contact">
            Contact Us
          </Link>
          <button
            id="delivery-location"
            className="locate"
            onClick={() => open("pin")}
          >
            <MapPin size={17} />
            <strong>{pin || "Location not set"}</strong>
            <em>{pin ? "Change" : "Select delivery location"}</em>
            <ChevronRight size={15} />
          </button>
          <Link
            className="coupon-chip"
            to="/offer-zone"
            aria-label="Offer Zone"
          >
            <TicketPercent size={20} /> Offer Zone
          </Link>
        </div>
        <div className="market-tools">
          <form
            key={location.search}
            className="search"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              nav(
                "/?q=" +
                  encodeURIComponent(
                    String(new FormData(e.currentTarget).get("q")).trim(),
                  ),
              );
            }}
          >
            <button aria-label="Submit search">
              <Search size={23} />
            </button>
            <input
              type="search"
              autoComplete="off"
              placeholder="Search everyday goods"
              aria-label="Search everyday goods"
              name="q"
              maxLength={100}
              defaultValue={new URLSearchParams(location.search).get("q") || ""}
            />
          </form>
          <div
            className="flyout"
            onMouseLeave={() => {
              if (menu === "preview") close();
            }}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) close();
            }}
          >
            <Link
              onMouseEnter={() => {
                if (matchMedia("(hover:hover)").matches)
                  setMenu((current) =>
                    current === "account" ? current : "preview",
                  );
              }}
              aria-label="Account"
              to="/account"
              onClick={close}
            >
              <CircleUserRound />
              <span>{me?.name || "Sign in"}</span>
            </Link>
            <button
              aria-expanded={menu === "account" || menu === "preview"}
              aria-label="Profile options"
              onClick={() => setMenu(menu === "account" ? "" : "account")}
            >
              <ChevronDown size={16} />
            </button>
            {(menu === "account" || menu === "preview") && (
              <div
                className="pop"
                onClick={(e) => {
                  if ((e.target as Element).closest("a")) close();
                }}
              >
                <strong>Your Account</strong>
                <Link to="/account">
                  <CircleUserRound />
                  My Profile
                </Link>
                <Link to={me ? "/orders" : "/account"}>
                  <Package />
                  Orders
                </Link>
                {me ? (
                  <Link to="/account/coupons">
                    <TicketPercent />
                    Coupons
                  </Link>
                ) : (
                  <button onClick={() => open("coupons")}>
                    <TicketPercent />
                    Coupons
                  </button>
                )}
                <Link to={me ? "/account/addresses" : "/account"}>
                  <MapPin />
                  Saved Addresses
                </Link>
                <Link to={me ? "/saved" : "/account"}>
                  <Heart />
                  Wishlist
                </Link>
                {me && (
                  <Link to="/account/notifications">
                    <Mail />
                    Notifications
                  </Link>
                )}
                <Link to={me ? "/account/help" : "/contact"}>
                  <HelpCircle />
                  Help Centre
                </Link>
                {me ? (
                  <button
                    onClick={async () => {
                      await api.post("/auth/logout");
                      access();
                      query.clear();
                      close();
                      nav("/");
                      notify("Signed out");
                    }}
                  >
                    <LogOut />
                    Logout
                  </button>
                ) : (
                  <Link to="/signup">
                    <CircleUserRound />
                    Create account
                  </Link>
                )}
              </div>
            )}
          </div>
          {!me && (
            <Link to="/signup" className="join-market">
              Sign up
            </Link>
          )}
          {account && (
            <Link className="store-access" to="/account#store-tools">
              {me?.seller
                ? "Seller Centre"
                : me?.admin
                  ? "Admin Centre"
                  : "Become a Seller"}
            </Link>
          )}
          <div
            className="flyout more-links"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) close();
            }}
          >
            <button
              aria-expanded={menu === "more"}
              onClick={() => setMenu(menu === "more" ? "" : "more")}
            >
              More <ChevronDown size={16} />
            </button>
            {menu === "more" && (
              <div className="pop" onClick={close}>
                {(account || cart) && (
                  <Link to="/">
                    <House />
                    Home
                  </Link>
                )}
                <Link to="/about">
                  <Info />
                  Our story
                </Link>
                <Link to="/contact">
                  <Mail />
                  Support
                </Link>
              </div>
            )}
          </div>
          <Link aria-label="Bag" className="cart-link" to="/bag">
            <ShoppingCart />
            <b>{count}</b>Cart
          </Link>
        </div>
      </nav>
      {account && (
        <div className="account-categories">
          <div>
            {["Audio", "Carry", "Tech", "Home"].map((x) => (
              <Link key={x} to={"/?category=" + x}>
                {x}
                <ChevronDown size={14} />
              </Link>
            ))}
            <Link to="/?q=Watch">Watches</Link>
            <Link to="/?q=Camera">Cameras</Link>
            <Link to="/offer-zone">Offer Zone</Link>
          </div>
        </div>
      )}
      <dialog
        ref={dialog}
        onClose={() => {
          close();
          setModal("");
        }}
        className="market-dialog"
        aria-label={modal === "pin" ? "Delivery location" : "Coupons"}
      >
        <button aria-label="Close" onClick={() => dialog.current?.close()}>
          <X />
        </button>
        {modal === "pin" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const value = String(new FormData(e.currentTarget).get("pin"));
              sessionStorage.setItem("deliveryPin", value);
              setPin(value);
              dialog.current?.close();
            }}
          >
            <h2>Delivery location</h2>
            <p>Use this PIN for a new delivery address at checkout.</p>
            <input
              name="pin"
              aria-label="Delivery PIN"
              placeholder="6-digit PIN"
              type="text"
              inputMode="numeric"
              required
              pattern="[1-9][0-9]{5}"
              maxLength={6}
              defaultValue={pin}
            />
            <button className="primary">Save location</button>
          </form>
        ) : (
          <>
            <h2>Available coupons</h2>
            {!discounts ? (
              <p>Loadingâ€¦</p>
            ) : discounts.length ? (
              discounts.map((c) => (
                <p key={c.code}>
                  <strong>{c.code}</strong> Â· {c.percent}% off until{" "}
                  {new Date(c.expires).toLocaleDateString()}
                </p>
              ))
            ) : (
              <p>No current offers.</p>
            )}
            <p>Enter the code in your bag before checkout.</p>
          </>
        )}
      </dialog>
    </header>
  );
}

const tabs = [
  ["For You", ShoppingBag, ""],
  ["Audio", Headphones, "Audio"],
  ["Carry", Backpack, "Carry"],
  ["Tech", Keyboard, "Tech"],
  ["Home", LampDesk, "Home"],
  ["Fashion", Shirt, "Fashion"],
  ["Beauty", Flower, "Beauty"],
  ["Stationery", Notebook, "Stationery"],
  ["Watches", Watch, "Watch"],
  ["Cameras", Camera, "Camera"],
  ["Drinkware", Coffee, "Mug"],
  ["Speakers", Speaker, "Speaker"],
  ["Travel", Briefcase, "Weekender"],
  ["Totes", ShoppingBasket, "Tote"],
  ["Deals", Tag, "deals"],
] as const;
export function Categories({
  selected,
  query,
  maximum,
  choose,
}: {
  selected: string;
  query: string;
  maximum: string;
  choose: (v: string) => void;
}) {
  const nav = useNavigate();
  const active = selected || query || (maximum ? "deals" : "");
  return (
    <div className="market-tabs">
      {tabs.map(([title, Icon, value], i) => (
        <button
          key={title}
          aria-pressed={active === value}
          onClick={() =>
            i === 0
              ? nav("/")
              : i < 8
                ? choose(value)
                : nav(value === "deals" ? "/offer-zone" : "/?q=" + value)
          }
        >
          <Icon />
          {title}
        </button>
      ))}
    </div>
  );
}

const promos = [
  ["Everyday audio", "Sound in full colour", 0, "Audio"],
  ["Home favourites", "Light up your nook", 1, "Home"],
  ["Travel essentials", "Pack for the day", 2, "Carry"],
  ["Desk upgrades", "Make space for tech", 11, "Tech"],
] as const;
export function Promotions({ items }: { items: Product[] }) {
  const me = useMe();
  const [index, select] = useState(0);
  const recent = (sessionStorage.getItem("viewed-" + (me?.id ?? "guest")) || "")
    .split(",")
    .map((id) => items.find((p) => p.product === Number(id) && p.available))
    .filter((p): p is Product => !!p);
  const featured = [10, 18, 3, 7, 6, 8, 11, 0]
    .map((n) =>
      items.find((p) => p.image === "/art/" + n + ".svg" && p.available),
    )
    .filter((p): p is Product => !!p);
  const deals = [...new Set([...recent, ...featured])].slice(0, 5);
  return (
    <>
      <section className="promo" aria-label="Featured products">
        <div className="promo-track" key={index}>
          {promos.map((_, i) => {
            const n = (i + index) % promos.length;
            const [label, title, art, category] = promos[n];
            const prices = items
              .filter((p) => p.category === category && p.available)
              .map((p) => Number(p.price));
            return (
              <Link
                key={title}
                className={"billboard theme" + n}
                to={"/?category=" + category}
                tabIndex={i < 2 ? 0 : -1}
              >
                <span className="burst">
                  <Sun />
                  MORROW
                  <br />
                  DAYS
                </span>
                <h2>{title}</h2>
                <strong>
                  {prices.length ? "From " + money(Math.min(...prices)) : label}
                </strong>
                <span className="promo-action">
                  Shop {category}
                  <ChevronRight size={15} />
                </span>
                <Photo src={"/art/" + art + ".svg"} alt="" />
              </Link>
            );
          })}
        </div>
        <div className="dot-row">
          <button
            aria-label="Previous feature"
            onClick={() => select((index + 3) % 4)}
          >
            <ChevronLeft size={17} />
          </button>
          {promos.map(([name], i) => (
            <button
              key={name}
              aria-label={"Show " + name}
              aria-pressed={i === index}
              onClick={() => select(i)}
            >
              <i />
            </button>
          ))}
          <button
            aria-label="Next feature"
            onClick={() => select((index + 1) % 4)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </section>
      {!!deals.length && (
        <section className="deals">
          <h2>
            {recent.length
              ? (me ? me.name.split(" ")[0] + ", still" : "Still") +
                " looking for these?"
              : me
                ? me.name.split(" ")[0] + ", deals for you"
                : "Deals picked for you"}
          </h2>
          <div className="deal-strip">
            {deals.map((p) => (
              <Link key={p.id} to={"/product/" + p.product + "?offer=" + p.id}>
                <Photo src={p.image} alt="" />
                {Number(p.mrp) > Number(p.price) && (
                  <b>â†“{Math.floor(100 * (1 - p.price / p.mrp))}%</b>
                )}
                <span>{p.title}</span>
                <strong>{money(p.price)}</strong>
              </Link>
            ))}
          </div>
          <div className="party" aria-hidden="true">
            <i>âœ¦</i>
            <span>â—¡</span>âœ¦
          </div>
        </section>
      )}
    </>
  );
}
