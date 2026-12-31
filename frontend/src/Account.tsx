import { useState, lazy, Suspense } from "react";
import { Link, useNavigate } from "react-router-dom";
import { write, api, query, access, useData, useMe, notify } from "./service";
const Operations = lazy(() => import("./Operations"));
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
const schema = z.object({
  email: z.string().email(),
  password: z.string().min(10),
  name: z.string().optional(),
});
export default function Account() {
  const me = useMe(),
    nav = useNavigate(),
    [join, set] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema) });
  const notes = useData<{ message: string; id: number }[]>(
    "/notifications",
    !!me,
  );
  const sessions = useData<{ id: number; created: string }[]>(
    "/auth/sessions",
    !!me,
  );
  const addresses = useData<{ id: number; address: string }[]>(
    "/addresses",
    !!me,
  );
  if (me)
    return (
      <section className="panel">
        <h2>{me.name}</h2>
        <p>{me.email}</p>
        <Link to="/orders">Your orders →</Link>
        <details>
          <summary>Profile and security</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              write(
                "/users/me",
                Object.fromEntries(new FormData(e.currentTarget)),
                "patch",
              );
            }}
          >
            <input
              aria-label="Display name"
              name="name"
              defaultValue={me.name}
              required
            />
            <button>Save profile</button>
          </form>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post(
                "/auth/change",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              location.reload();
            }}
          >
            <input
              name="token"
              type="password"
              required
              placeholder="Current password"
            />
            <input
              name="password"
              type="password"
              minLength={10}
              required
              placeholder="New password"
            />
            <button>Change password and sign out</button>
          </form>
          {sessions?.map((s) => (
            <div key={s.id} className="row">
              {new Date(s.created).toLocaleString()}
              <button
                onClick={async () => {
                  await api.delete("/auth/sessions/" + s.id);
                  location.reload();
                }}
              >
                Revoke session
              </button>
            </div>
          ))}
        </details>
        <details>
          <summary>Delivery addresses</summary>
          {addresses?.map((a) => (
            <div className="row" key={a.id}>
              {a.address}
              <button onClick={() => write("/addresses/" + a.id, {}, "delete")}>
                Remove
              </button>
            </div>
          ))}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              await write("/addresses", Object.fromEntries(new FormData(form)));
              form.reset();
            }}
          >
            <input
              required
              minLength={8}
              name="address"
              placeholder="Street, city and PIN"
            />
            <button>Add address</button>
          </form>
        </details>
        <Suspense>
          <Operations admin={me.admin} seller={me.seller?.status} />
        </Suspense>
        {notes?.map((x) => (
          <p key={x.id}>{x.message}</p>
        ))}
        <button
          className="primary"
          onClick={async () => {
            await api.post("/auth/logout");
            access();
            query.clear();
            nav("/");
          }}
        >
          Sign out everywhere
        </button>
      </section>
    );
  return (
    <>
      <form
        className="panel"
        onSubmit={handleSubmit(async (data) => {
          if (join) {
            const res = await api.post("/auth/register", data);
            if (!res.data.development_token) {
              notify("Check your email to verify");
              return;
            }
            await api.post("/auth/verify", {
              token: res.data.development_token,
            });
          }
          access((await api.post("/auth/login", data)).data.access);
          await api.post("/cart/merge");
          query.clear();
          nav("/bag");
        })}
      >
        <h2>{join ? "Create account" : "Welcome back"}</h2>
        {join && (
          <input placeholder="Full name" required {...register("name")} />
        )}
        <input placeholder="Email" {...register("email")} />
        <input
          placeholder="Password"
          type="password"
          {...register("password")}
        />
        <p>{errors.email?.message || errors.password?.message}</p>
        <button className="primary">{join ? "Register" : "Sign in"}</button>
        <button type="button" onClick={() => set(!join)}>
          {join ? "Already registered? Sign in" : "Create an account"}
        </button>
      </form>
      <details className="panel">
        <summary>Verify email or recover password</summary>
        {["verify", "forgot", "reset"].map((action) => (
          <form
            className="mt-4"
            key={action}
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post(
                "/auth/" + action,
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              notify(
                action === "forgot"
                  ? "Check your email or local API console"
                  : "Done. You can sign in.",
              );
            }}
          >
            {action === "forgot" ? (
              <input
                name="email"
                required
                type="email"
                placeholder="Recovery email"
              />
            ) : (
              <input name="token" required placeholder={action + " token"} />
            )}
            {action === "reset" && (
              <input
                name="password"
                required
                minLength={10}
                type="password"
                placeholder="New password"
              />
            )}
            <button>
              {action === "verify"
                ? "Verify email"
                : action === "forgot"
                  ? "Request reset"
                  : "Reset password"}
            </button>
          </form>
        ))}
      </details>
    </>
  );
}
