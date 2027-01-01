import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ChevronRight,
  Package,
  UserRound,
  FolderHeart,
  LogOut,
  Trash2,
  CircleHelp,
} from "lucide-react";
import { Photo } from "./Market";
import {
  type Me,
  type Product,
  api,
  access,
  query,
  notify,
  money,
  write,
  useResource,
} from "./service";

export function ProfileFrame({
  me,
  tab,
  children,
}: {
  me: Me;
  tab: string;
  children: ReactNode;
}) {
  const nav = useNavigate();
  const { hash } = useLocation();
  useEffect(() => {
    document
      .querySelector('.profile-menu [aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
    if (hash === "#store-tools")
      document.getElementById("store-tools")?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [tab, hash]);
  const link = (url: string, title: string) => (
    <Link aria-current={tab === url ? "page" : undefined} to={url}>
      {title}
    </Link>
  );
  return (
    <div className="profile-layout">
      <div className="profile-sidebar">
        <div className="hello-card">
          <div className="portrait" aria-hidden="true">
            <UserRound />
          </div>
          <div>
            <small>Hello,</small>
            <strong>{me.name}</strong>
          </div>
        </div>
        <div className="profile-menu">
          <Link className="profile-heading" to="/orders">
            <Package />
            My Orders
            <ChevronRight />
          </Link>
          <div className="profile-group">
            <div className="profile-heading">
              <UserRound />
              Account settings
            </div>
            {link("/account", "Profile Information")}
            {link("/account/addresses", "Manage Addresses")}
          </div>
          <div className="profile-group">
            <div className="profile-heading">
              <FolderHeart />
              My Stuff
            </div>
            {link("/account/coupons", "My Coupons")}
            {link("/saved", "My Wishlist")}
            {link("/account/notifications", "Notifications")}
          </div>
          <Link
            className="profile-heading"
            aria-current={tab === "/account/help" ? "page" : undefined}
            to="/account/help"
          >
            <CircleHelp />
            Help Centre
          </Link>
          <button
            className="profile-heading"
            onClick={async () => {
              await api.post("/auth/logout");
              access();
              query.clear();
              nav("/");
            }}
          >
            <LogOut />
            Sign out everywhere
          </button>
        </div>
      </div>
      <section className="profile-content" key={tab}>
        {children}
      </section>
    </div>
  );
}

export function Personal({ me }: { me: Me }) {
  const [edit, change] = useState("");
  const [busy, setBusy] = useState(false);
  const names = me.name.trim().split(/\s+/);
  function title(label: string, field: string) {
    return (
      <div className="edit-title">
        <h2>{label}</h2>
        <button
          type="button"
          disabled={busy}
          onClick={() => change(edit === field ? "" : field)}
        >
          {edit === field ? "Cancel" : "Edit"}
        </button>
      </div>
    );
  }
  return (
    <form
      className="personal"
      key={edit + me.name}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!edit || busy) return;
        const data = new FormData(e.currentTarget);
        const body =
          edit === "name"
            ? {
                name: [data.get("first"), data.get("last")].join(" ").trim(),
                gender: data.get("gender") || null,
              }
            : { mobile: data.get("mobile") || null };
        setBusy(true);
        try {
          await write("/users/me", body, "patch");
          change("");
          notify("Profile saved");
        } catch {
          notify("Unable to save. Check your details and try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <div>
        {title("Personal Information", "name")}
        <div className="name-fields">
          <input
            aria-label="First name"
            name="first"
            required
            maxLength={80}
            disabled={edit !== "name"}
            defaultValue={names.slice(0, -1).join(" ") || me.name}
          />
          <input
            aria-label="Last name"
            name="last"
            placeholder="Last name"
            maxLength={80}
            disabled={edit !== "name"}
            defaultValue={names.length > 1 ? names.at(-1) : ""}
          />
        </div>
        <fieldset disabled={edit !== "name"}>
          <legend>Your Gender</legend>
          {[
            "Male",
            "Female",
            ...(edit === "name" || me.gender === "Non-binary"
              ? ["Non-binary"]
              : []),
            ...(edit === "name" ? [""] : []),
          ].map((g) => (
            <label key={g}>
              <input
                name="gender"
                type="radio"
                value={g}
                defaultChecked={(me.gender || "") === g}
              />
              {g || "Prefer not to say"}
            </label>
          ))}
        </fieldset>
        {edit === "name" && (
          <button className="blue-action" disabled={busy}>
            Save changes
          </button>
        )}
      </div>
      <div>
        <h2>Email Address</h2>
        <input aria-label="Email Address" value={me.email} disabled />
      </div>
      <div>
        {title("Mobile Number", "mobile")}
        <input
          aria-label="Mobile Number"
          type="tel"
          name="mobile"
          pattern="[+]?[0-9]{7,15}"
          title="Enter 7 to 15 digits with an optional + prefix"
          placeholder="Add a mobile number"
          defaultValue={me.mobile || ""}
          disabled={edit !== "mobile"}
        />
        {edit === "mobile" && (
          <button className="blue-action" disabled={busy}>
            Save number
          </button>
        )}
      </div>
    </form>
  );
}

export function Coupons() {
  const coupons =
    useResource<{ code: string; percent: number; expires: string }[]>(
      "/coupons",
    );
  return (
    <>
      <h2>Available Coupons</h2>
      {coupons.isError ? (
        <button onClick={() => coupons.refetch()}>Retry loading coupons</button>
      ) : coupons.isPending ? (
        <p>Loading coupons…</p>
      ) : !coupons.data.length ? (
        <p>No active coupons.</p>
      ) : (
        coupons.data.map((c) => (
          <div className="coupon-row" key={c.code}>
            <div className="row">
              <strong>{c.percent}% off your order</strong>
              <small>
                Valid till{" "}
                {new Date(c.expires).toLocaleDateString("en-IN", {
                  dateStyle: "medium",
                })}
              </small>
            </div>
            <div className="row">
              <span>
                Use code <b>{c.code}</b> in your bag
              </span>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(c.code);
                    notify("Coupon copied");
                  } catch {
                    notify("Enter " + c.code + " in your bag");
                  }
                }}
              >
                Copy code
              </button>
            </div>
            <details>
              <summary>View T&amp;C</summary>
              <p>
                Use once per account. Enter the code before placing your order.
                Only one coupon can be applied at a time.
              </p>
            </details>
          </div>
        ))
      )}
    </>
  );
}
export function Wishlist() {
  const list = useResource<Product[]>("/wishlist");
  if (list.isError)
    return (
      <button onClick={() => list.refetch()}>Retry loading wishlist</button>
    );
  if (list.isPending) return <p>Loading wishlist…</p>;
  return (
    <div className="wish-page">
      <h2>My Wishlist ({list.data.length})</h2>
      {!list.data.length && (
        <p>
          Your wishlist is empty. <Link to="/">Explore products</Link>
        </p>
      )}
      {list.data.map((item) => (
        <div key={item.id} className="wish-row">
          <Link to={"/product/" + item.product + "?offer=" + item.id}>
            <div>
              <Photo src={item.image} alt="" />
            </div>
            <div>
              {item.title}
              <div className="wish-price">
                <strong>{money(item.price)}</strong>
                {Number(item.mrp) > Number(item.price) && (
                  <>
                    <del>{money(item.mrp)}</del>
                    <span>
                      {Math.floor(100 * (1 - item.price / item.mrp))}% off
                    </span>
                  </>
                )}
              </div>
              {!item.available && <small>Out of stock</small>}
            </div>
          </Link>
          <button
            aria-label={"Remove " + item.title}
            onClick={() =>
              write("/wishlist/" + item.id + "?save=false", {}, "put")
            }
          >
            <Trash2 size={18} />
          </button>
        </div>
      ))}
    </div>
  );
}
