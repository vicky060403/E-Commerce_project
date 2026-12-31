import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Sun,
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  CheckCircle,
} from "lucide-react";
import { api, useMe } from "./service";

const edits = [
  [
    "Sound in",
    "full colour",
    "Arc Studio Headphones",
    "ARC",
    "STUDIO",
    "0",
    "1",
  ],
  ["Light up", "your nook", "Halo Table Lamp", "HALO", "HOME", "1", "2"],
  ["Pack for", "the day", "Field Daypack", "FIELD", "CARRY", "2", "3"],
];

export function Spotlight() {
  const [index, change] = useState(0);
  const [lead, end, title, line1, line2, art, id] = edits[index];
  return (
    <section
      className={"hero edit" + index}
      aria-label="Featured products"
      aria-roledescription="carousel"
    >
      <div aria-live="polite" aria-atomic="true">
        <span className="eyebrow">
          <Sun size={16} /> THE EDIT · 0{index + 1}
        </span>
        <h1>
          {lead}
          <br />
          {end}
          <span>.</span>
        </h1>
        <p>Meet the {title}.</p>
        <Link className="primary" to={"/product/" + id}>
          Shop the edit <ArrowUpRight size={18} />
        </Link>
      </div>
      <div className="orbit">
        <img key={art} alt={title} src={"/art/" + art + ".svg"} />
      </div>
      <span className="stamp">
        {line1}
        <br />
        {line2}
      </span>
      <div className="slide-controls">
        <button
          aria-label="Previous feature"
          onClick={() => change((index + edits.length - 1) % edits.length)}
        >
          <ArrowLeft size={17} />
        </button>
        {edits.map((item, i) => (
          <button
            key={item[2]}
            aria-label={"Show " + item[2]}
            aria-pressed={index === i}
            onClick={() => change(i)}
          >
            <i />
          </button>
        ))}
        <button
          aria-label="Next feature"
          onClick={() => change((index + 1) % edits.length)}
        >
          <ArrowRight size={17} />
        </button>
      </div>
    </section>
  );
}

export function About() {
  return (
    <>
      <section className="hero edit1">
        <span className="eyebrow">
          <Sun size={16} /> ABOUT US
        </span>
        <h1>
          Everyday
          <br />
          by design<span>.</span>
        </h1>
        <p className="max-w-sm">
          Morrow brings independent sellers together in one shop for home,
          audio, tech and travel essentials.
        </p>
        <Link className="primary" to="/">
          Explore the shop <ArrowUpRight size={18} />
        </Link>
        <div className="orbit">
          <img src="/art/1.svg" alt="Sage Halo lamp" />
        </div>
      </section>
      <h2 className="my-6">Meet the shops</h2>
      <div className="grid gap-5 md:grid-cols-2">
        {["Studio Fern", "North Works"].map((name, i) => (
          <Link
            key={name}
            className="studio"
            to={i ? "/?category=Home" : "/?category=Carry"}
          >
            <img src={i ? "/art/9.svg" : "/art/10.svg"} alt="" />
            <div>
              <h3>{name}</h3>
              <p>
                {i
                  ? "Warm lighting and tableware for quiet corners."
                  : "Bags and accessories for the daily commute."}
              </p>
              <b>Shop {i ? "home" : "carry"} →</b>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}

export function Contact() {
  const me = useMe();
  const [state, update] = useState("idle");
  return (
    <div className="support">
      <section>
        <span className="eyebrow">
          <Sun size={16} /> CONTACT US
        </span>
        <h1>
          How can
          <br />
          we help<span>?</span>
        </h1>
        <details>
          <summary>Where is my order?</summary>
          <p>
            Sign in and open the timeline in{" "}
            <Link to="/orders">Your orders</Link> to see shipment updates and
            tracking details.
          </p>
        </details>
        <details>
          <summary>How do I request a return?</summary>
          <p>
            Open a delivered order, select the item and quantity, enter the
            refund amount and submit your request.
          </p>
        </details>
        <details>
          <summary>Can I cancel an order?</summary>
          <p>
            You can cancel while payment is pending or the order is confirmed.
            Open Your orders and choose Cancel order.
          </p>
        </details>
      </section>
      <section className="panel">
        <h2>Message the team</h2>
        {!me ? (
          <>
            <p>
              Sign in to send a private message about an order or ask a product
              question.
            </p>
            <Link className="primary" to="/account">
              Sign in
            </Link>
            <Link to="/signup">Create an account →</Link>
          </>
        ) : state === "sent" ? (
          <>
            <CheckCircle />
            <p role="status">Your message reached the store team.</p>
            <button onClick={() => update("idle")}>Send another message</button>
          </>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const message = String(
                new FormData(e.currentTarget).get("message"),
              ).trim();
              if (message.length < 5) {
                update("short");
                return;
              }
              update("sending");
              try {
                await api.post("/contact", { message });
                update("sent");
              } catch {
                update("error");
              }
            }}
          >
            <label htmlFor="message">Your message</label>
            <textarea
              id="message"
              name="message"
              rows={6}
              minLength={5}
              maxLength={1000}
              required
              placeholder="What can we help with?"
            />
            <small>
              Include your order number if relevant. Leave out passwords and
              card details.
            </small>
            {state === "short" && (
              <p role="alert">Please enter at least five characters.</p>
            )}
            {state === "error" && (
              <p role="alert">
                We couldn’t send your message. Please try again.
              </p>
            )}
            <button className="primary" disabled={state === "sending"}>
              {state === "sending" ? "Sending…" : "Send message"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
