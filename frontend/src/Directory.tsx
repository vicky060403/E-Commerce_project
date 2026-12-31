import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, notify, write, useResource } from "./service";

type Entry = {
  id: number;
  email: string;
  name: string;
  active: boolean;
  verified: boolean;
  created: string;
  roles: string[];
};
type Page = { items: Entry[]; next: number | null };
type Audit = { id: number; user: number; created: string; action: string };

export default function Directory({ actor }: { actor: number }) {
  const [open, show] = useState(false);
  const [log, showLog] = useState(false);
  const [term, search] = useState("");
  const [pages, page] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const before = pages.at(-1);
  const users = useQuery({
    queryKey: ["account-directory", actor, term, before],
    queryFn: async () =>
      (await api.post<Page>("/admin/users/search", { query: term, before }))
        .data,
    enabled: open,
    gcTime: 0,
  });
  const audit = useResource<Audit[]>("/admin/audit", log);
  async function change(user: Entry) {
    const label = user.active ? "Deactivate" : "Activate";
    if (
      !window.confirm(
        label +
          " " +
          user.email +
          "?" +
          (user.active ? " This will end all their sessions." : ""),
      )
    )
      return;
    setBusy(true);
    try {
      await write(
        "/admin/users/" + user.id + "?approve=" + !user.active,
        {},
        "patch",
      );
      notify("Account status updated.");
    } catch {
      notify("Could not update the account. Refresh and try again.");
    } finally {
      setBusy(false);
    }
  }
  const next = users.data?.next;
  return (
    <>
      <details onToggle={(e) => show(e.currentTarget.open)}>
        <summary>Registered users</summary>
        {open && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                search(
                  String(new FormData(e.currentTarget).get("term")).trim(),
                );
                page([]);
              }}
            >
              <label>
                Find by name or email
                <input
                  name="term"
                  type="search"
                  autoComplete="off"
                  maxLength={150}
                  placeholder="Name or email"
                />
              </label>
              <button>Search users</button>
            </form>
            {users.isError ? (
              <button onClick={() => users.refetch()}>
                Retry loading accounts
              </button>
            ) : users.isPending ? (
              <p role="status">Loading accounts…</p>
            ) : !users.data.items.length ? (
              <p role="status">No matching accounts.</p>
            ) : (
              users.data.items.map((user) => (
                <div className="border-t border-stone-300 py-3" key={user.id}>
                  <div className="row">
                    <strong>{user.name}</strong>
                    <small>#{user.id}</small>
                  </div>
                  <div>{user.email}</div>
                  <small>
                    {user.roles.join(", ")} · Joined{" "}
                    {new Date(user.created).toLocaleDateString()}
                  </small>
                  <div className="row">
                    <span>
                      {user.verified ? "Verified" : "Unverified"} ·{" "}
                      {user.active ? "Active" : "Inactive"}
                    </span>
                    {user.id !== actor && (
                      <button disabled={busy} onClick={() => change(user)}>
                        {user.active ? "Deactivate" : "Activate"}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
            <div className="row">
              {pages.length > 0 && (
                <button onClick={() => page(pages.slice(0, -1))}>
                  Previous users
                </button>
              )}
              {next && (
                <button onClick={() => page([...pages, next])}>
                  More users
                </button>
              )}
            </div>
          </>
        )}
      </details>
      <details onToggle={(e) => showLog(e.currentTarget.open)}>
        <summary>Recent admin actions</summary>
        {log &&
          (audit.isError ? (
            <button onClick={() => audit.refetch()}>
              Retry loading actions
            </button>
          ) : audit.isPending ? (
            <p role="status">Loading actions…</p>
          ) : !audit.data.length ? (
            <p>No actions recorded.</p>
          ) : (
            audit.data.map((row) => (
              <p key={row.id}>
                <small>
                  {new Date(row.created).toLocaleString()} · User #{row.user}
                </small>
                <br />
                {row.action}
              </p>
            ))
          ))}
      </details>
    </>
  );
}
