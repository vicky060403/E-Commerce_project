import { useState } from "react";
import { EllipsisVertical, Plus } from "lucide-react";
import { type Me, useResource, write, notify } from "./service";

type Entry = {
  id: number;
  address: string;
  details: null | {
    kind: string;
    recipient: string;
    phone: string;
    street: string;
    city: string;
    state: string;
    pin: string;
  };
};

export default function AddressBook({ user }: { user: Me }) {
  const list = useResource<Entry[]>("/addresses");
  const [editing, edit] = useState<Entry | "new" | null>(null);
  const [menu, show] = useState<number | null>(null);
  const [busy, lock] = useState(false);
  const entry = editing === "new" ? null : editing;
  const saved = entry?.details;
  const form = (
    <form
      key={entry?.id ?? "new"}
      onSubmit={async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        lock(true);
        try {
          await write(
            entry ? "/addresses/" + entry.id : "/addresses",
            data,
            entry ? "put" : "post",
          );
          edit(null);
          notify(entry ? "Address updated" : "Address added");
        } finally {
          lock(false);
        }
      }}
    >
      <strong>{entry ? "Edit address" : "Add a new address"}</strong>
      <label>
        Full name
        <input
          name="recipient"
          required
          maxLength={80}
          autoComplete="name"
          defaultValue={saved?.recipient ?? user.name}
        />
      </label>
      <label>
        Mobile number
        <input
          name="phone"
          type="tel"
          inputMode="numeric"
          required
          pattern="[0-9]{10}"
          maxLength={10}
          placeholder="10-digit mobile number"
          autoComplete="tel-national"
          defaultValue={saved?.phone ?? user.mobile?.replace(/^\+91/, "")}
        />
      </label>
      <label className="wide">
        Street address
        <textarea
          name="street"
          required
          minLength={3}
          maxLength={200}
          autoComplete="street-address"
          placeholder="House number, street, locality and landmark"
          defaultValue={saved?.street ?? entry?.address}
        />
      </label>
      <label>
        City or district
        <input
          name="city"
          required
          maxLength={60}
          autoComplete="address-level2"
          defaultValue={saved?.city}
        />
      </label>
      <label>
        State or union territory
        <input
          name="state"
          required
          maxLength={60}
          autoComplete="address-level1"
          defaultValue={saved?.state}
        />
      </label>
      <label>
        PIN code
        <input
          name="pin"
          required
          pattern="[1-9][0-9]{5}"
          inputMode="numeric"
          maxLength={6}
          autoComplete="postal-code"
          defaultValue={
            saved?.pin ?? entry?.address.match(/\b[1-9]\d{5}\b/)?.[0]
          }
        />
      </label>
      <fieldset>
        <legend>Address type</legend>
        {["Home", "Work", "Other"].map((k) => (
          <label key={k}>
            <input
              name="kind"
              value={k}
              type="radio"
              defaultChecked={(saved?.kind ?? "Home") === k}
            />
            {k}
          </label>
        ))}
      </fieldset>
      <div className="wide">
        <button className="blue-action" disabled={busy}>
          Save address
        </button>
        <button type="button" disabled={busy} onClick={() => edit(null)}>
          Cancel
        </button>
      </div>
    </form>
  );
  return (
    <div className="address-book">
      <h2>Manage Addresses</h2>
      {editing === "new" ? (
        form
      ) : (
        <button
          className="new-address"
          disabled={!!editing || busy}
          onClick={() => edit("new")}
        >
          <Plus size={19} />
          Add a new address
        </button>
      )}
      {list.isError ? (
        <p role="alert">
          Could not load addresses.{" "}
          <button onClick={() => list.refetch()}>Try again</button>
        </p>
      ) : !list.data ? (
        <p role="status">Loading addresses…</p>
      ) : !list.data.length && !editing ? (
        <p>No saved addresses yet.</p>
      ) : null}
      {list.data?.map((a) => {
        const d = a.details;
        if (entry?.id === a.id) return form;
        return (
          <article key={a.id} className="address-card">
            <div
              className="address-menu"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) show(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  show(null);
                  e.currentTarget.querySelector("button")?.focus();
                }
              }}
            >
              <button
                type="button"
                aria-label="Address options"
                aria-expanded={menu === a.id}
                disabled={busy || !!editing}
                onClick={() => show(menu === a.id ? null : a.id)}
              >
                <EllipsisVertical size={20} />
              </button>
              {menu === a.id && (
                <div>
                  <button
                    autoFocus
                    onClick={() => {
                      show(null);
                      edit(a);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    onClick={async () => {
                      show(null);
                      if (!window.confirm("Delete this saved address?")) return;
                      lock(true);
                      try {
                        await write("/addresses/" + a.id, {}, "delete");
                        notify("Address deleted");
                      } finally {
                        lock(false);
                      }
                    }}
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
            <span>{d?.kind ?? "Saved"}</span>
            {d ? (
              <>
                <strong>
                  {d.recipient} <b>{d.phone}</b>
                </strong>
                <p>
                  {d.street}, {d.city}, {d.state} – <b>{d.pin}</b>
                </p>
              </>
            ) : (
              <p>{a.address}</p>
            )}
          </article>
        );
      })}
    </div>
  );
}
