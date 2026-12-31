import { lazy, Suspense, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { write, api, query, access, useData, useMe, notify } from "./service";
const Operations = lazy(() => import("./Operations"));
const Directory = lazy(() => import("./Directory"));
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
const schema = z.object({
  email: z.string().email(),
  password: z.string().min(10),
  name: z.string().optional(),
});
export default function Account() {
  const [needsVerification, setNeedsVerification] = useState(false);
  const me = useMe(),
    nav = useNavigate(),
    join = useLocation().pathname === "/signup";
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
          {me.manage_accounts && <Directory actor={me.id} />}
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
              setNeedsVerification(true);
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
          autoComplete={join ? "new-password" : "current-password"}
          {...register("password")}
        />
        {!join && (
          <Link className="forgot" to="/forgot-password">
            Forgot password?
          </Link>
        )}
        {(errors.email || errors.password) && (
          <p role="alert">
            {errors.email?.message || errors.password?.message}
          </p>
        )}
        <button className="primary">{join ? "Register" : "Sign in"}</button>
        <button
          type="button"
          onClick={() => nav(join ? "/account" : "/signup")}
        >
          {join ? "Already registered? Sign in" : "Create an account"}
        </button>
      </form>
      {join && needsVerification && (
        <form
          className="panel"
          onSubmit={async (e) => {
            e.preventDefault();
            await api.post(
              "/auth/verify",
              Object.fromEntries(new FormData(e.currentTarget)),
            );
            setNeedsVerification(false);
            nav("/account");
            notify("Email verified. You can sign in.");
          }}
        >
          <input name="token" required placeholder="Verification token" />
          <button>Verify email</button>
        </form>
      )}
    </>
  );
}

export function ForgotPassword() {
  const nav = useNavigate();
  const [step, setStep] = useState<"request" | "reset" | "local">("request");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = step === "request";
  return (
    <form
      className="panel recovery"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setError("");
        if (!request && form.get("password") !== form.get("confirm")) {
          setError("Passwords must match.");
          return;
        }
        setBusy(true);
        try {
          if (request) {
            const { data } = await api.post("/auth/forgot", {
              email: form.get("email"),
            });
            setStep(data.local ? "local" : "reset");
          } else {
            await api.post("/auth/reset", {
              token: String(form.get("token")).trim(),
              password: form.get("password"),
            });
            access();
            query.clear();
            nav("/account", { replace: true });
            notify("Password updated. Sign in with your new password.");
          }
        } catch {
          setError(
            request
              ? "Could not request a reset. Check your email address and try again."
              : "Could not reset your password. Check the token or request a new one.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <Link to="/account" className="flex items-center gap-2">
        <ArrowLeft size={16} /> Back to sign in
      </Link>
      <h2>{request ? "Forgot password?" : "Reset your password"}</h2>
      {request ? (
        <>
          <p>Enter your account email to request a password reset.</p>
          <label>
            Email address
            <input type="email" autoComplete="email" name="email" required />
          </label>
        </>
      ) : (
        <>
          {step === "local" ? (
            <p role="status">
              Local development has no email delivery. Run{" "}
              <code>
                .&#92;.venv&#92;Scripts&#92;python.exe -m app.local_reset
              </code>{" "}
              in the backend folder to get a reset token.
            </p>
          ) : (
            <p role="status">
              If the account exists, check your inbox for a reset token. It
              expires in 30 minutes.
            </p>
          )}
          <label>
            Reset token
            <input name="token" required autoComplete="off" />
          </label>
          <label>
            New password
            <input
              name="password"
              type="password"
              required
              minLength={10}
              maxLength={128}
              autoComplete="new-password"
              placeholder="At least 10 characters"
            />
          </label>
          <label>
            Confirm new password
            <input
              name="confirm"
              type="password"
              required
              minLength={10}
              maxLength={128}
              autoComplete="new-password"
            />
          </label>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        {busy
          ? "Please wait..."
          : request
            ? "Request password reset"
            : "Reset password"}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setStep(request ? "reset" : "request");
          setError("");
        }}
      >
        {request ? "I already have a reset token" : "Request another reset"}
      </button>
    </form>
  );
}
