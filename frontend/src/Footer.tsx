import {
  ArrowUp,
  CircleHelp,
  CreditCard,
  Heart,
  Package,
  Store,
  Sun,
} from "lucide-react";
import { Link } from "react-router-dom";

const year = new Date().getFullYear();

export default function Footer({ signedIn }: { signedIn: boolean }) {
  const orders = signedIn ? "/orders" : "/account";
  const saved = signedIn ? "/saved" : "/account";
  const groups = [
    {
      title: "About",
      links: [
        ["About Us", "/about"],
        ["Contact Us", "/contact"],
        ["Our shops", "/about"],
      ],
    },
    {
      title: "Collections",
      links: ["Audio", "Home", "Carry", "Tech"].map((name) => [
        name,
        "/?category=" + name,
      ]),
    },
    {
      title: "Shopping",
      links: [
        ["All products", "/"],
        ["Under ₹1,000", "/?maximum=999"],
        ["Saved goods", saved],
        ["Shopping bag", "/bag"],
      ],
    },
    {
      title: "Account & help",
      links: [
        [signedIn ? "My profile" : "Sign in", "/account"],
        ["Track an order", orders],
        ["Returns & cancellations", "/contact"],
        ["Password recovery", "/forgot-password"],
      ],
    },
  ];
  function top() {
    window.scrollTo(0, 0);
    document.getElementById("content")?.focus({ preventScroll: true });
  }
  return (
    <footer className="store-footer">
      <details className="footer-intro">
        <summary>Morrow — Your shop for everyday goods</summary>
        <p>
          Explore audio, home, carry and tech from independent sellers. Compare
          offers, save favourites and follow each delivery from your account.
        </p>
      </details>
      <div className="footer-columns">
        {groups.map((group) => (
          <section key={group.title}>
            <h2>{group.title}</h2>
            {group.links.map(([label, path]) => (
              <Link key={label} to={path} onClick={top}>
                {label}
              </Link>
            ))}
          </section>
        ))}
        <section className="footer-contact">
          <h2>Write to us</h2>
          <p>
            Have a question about a product or order? Sign in to message the
            Morrow team.
          </p>
          <Link to="/contact" onClick={top}>
            Contact support →
          </Link>
        </section>
        <section>
          <h2>Payments</h2>
          <p>
            Prices are shown in Indian rupees. Checkout is in test mode. No real
            money is charged.
          </p>
          <div className="footer-badges">
            <span>₹ INR</span>
            <span>
              <CreditCard size={15} /> Test mode
            </span>
          </div>
        </section>
      </div>
      <div className="footer-bar">
        <Link to="/" onClick={top}>
          <Store />
          Shop all
        </Link>
        <Link to={saved} onClick={top}>
          <Heart />
          Wishlist
        </Link>
        <Link to={orders} onClick={top}>
          <Package />
          My orders
        </Link>
        <Link to="/contact" onClick={top}>
          <CircleHelp />
          Help centre
        </Link>
        <span>
          <Sun />© {year} Morrow
        </span>
        <button type="button" onClick={top}>
          <ArrowUp />
          Back to top
        </button>
      </div>
    </footer>
  );
}
