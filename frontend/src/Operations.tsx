import { useData } from "./service";
import { write, notify } from "./service";
type Row = {
  parent?: number;
  id: number;
  name: string;
  title: string;
  version: number;
  available: number;
  price: number;
  mrp: number;
  status: string;
  order_id: number;
  address: string;
  owned: boolean;
  product: number;
  category: number;
  brand: number;
  specs: Record<string, string>;
  description: string;
  lines: { id: number; qty: number; title: string }[];
};
export default function Operations({
  admin,
  seller,
}: {
  admin: boolean;
  seller?: string;
}) {
  const settlements = useData<
    { id: number; amount: string; status: string; order_id: number }[]
  >(
    admin ? "/admin/settlements" : "/sellers/settlements",
    admin || seller === "approved",
  );
  const failed = useData<{ id: number; failures: number }[]>(
    "/admin/deliveries",
    admin,
  );
  const pending = useData<Record<string, Row[]>>("/admin", admin);
  const coupons = useData<{ code: string; percent: number; expires: string }[]>(
    "/coupons",
    admin,
  );
  const refunds = useData<
    {
      id: number;
      order_id: number;
      amount: string;
      item: number;
      units: number;
    }[]
  >("/refunds", admin);
  const totals = useData<{ orders: number; gross: string }>(
    "/analytics",
    admin,
  );
  const inventory = useData<Row[]>("/inventory", seller === "approved");
  const shipments = useData<Row[]>("/shipments", seller === "approved");
  const steps = [
    "CONFIRMED",
    "PROCESSING",
    "SHIPPED",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
  ];
  const categories = useData<Row[]>("/categories"),
    brands = useData<Row[]>("/brands");
  return (
    <>
      {admin && (
        <details>
          <summary>Categories and subcategories</summary>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const fields = new FormData(form);
              await write("/categories", {
                name: fields.get("name"),
                parent: Number(fields.get("parent")) || null,
              });
              form.reset();
              notify("Category created.");
            }}
          >
            <label>
              Category name
              <input name="name" required minLength={2} maxLength={80} />
            </label>
            <label>
              Parent category
              <select name="parent">
                <option value="">Top level</option>
                {categories?.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <button>Create category</button>
          </form>
        </details>
      )}
      {admin && (
        <details>
          <summary>Discount coupons</summary>
          {coupons?.map((c) => (
            <p key={c.code}>
              <b>{c.code}</b> · {c.percent}% off · Expires{" "}
              {new Date(c.expires).toLocaleDateString()}
            </p>
          ))}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const data = new FormData(form);
              try {
                await write("/coupons", {
                  code: String(data.get("code")).toUpperCase(),
                  percent: Number(data.get("percent")),
                  days: Number(data.get("days")),
                });
                form.reset();
                notify("Coupon created.");
              } catch {
                return;
              }
            }}
          >
            <label>
              Coupon code
              <input
                name="code"
                required
                pattern="[a-zA-Z0-9]{3,25}"
                title="3 to 25 letters or digits"
              />
            </label>
            <div className="row">
              <label>
                Discount (%)
                <input type="number" name="percent" min={1} max={99} required />
              </label>
              <label>
                Valid for (days)
                <input type="number" name="days" min={1} max={365} required />
              </label>
            </div>
            <button>Create coupon</button>
          </form>
        </details>
      )}
      {failed?.map((x) => (
        <div className="row" key={x.id}>
          Delivery #{x.id} failed {x.failures} times
          <button
            onClick={async () => {
              const res = await write("/admin/deliveries/" + x.id + "/retry");
              notify(
                res.status === "expired"
                  ? "Token expired. Request a fresh email."
                  : "Queued for retry",
              );
            }}
          >
            Retry email
          </button>
        </div>
      ))}
      {totals && (
        <h3>
          {totals.orders} paid orders · ₹{totals.gross || 0} gross
        </h3>
      )}
      {settlements?.length ? (
        <details>
          <summary>Seller settlements</summary>
          {settlements.map((x) => (
            <div key={x.id}>
              #{x.order_id} INR {x.amount} ({x.status})
              {admin && x.status !== "simulated" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const params = new URLSearchParams(
                      new FormData(e.currentTarget) as unknown as Record<
                        string,
                        string
                      >,
                    );
                    if (x.status === "recovery_review") {
                      write(
                        "/admin/settlements/" + x.id + "/recover",
                        Object.fromEntries(params),
                      );
                      return;
                    }
                    write(
                      "/admin/settlements/" + x.id + "?" + params,
                      {},
                      "patch",
                    );
                  }}
                >
                  <input
                    aria-label={
                      x.status === "recovery_review"
                        ? "Amount to recover"
                        : "Settlement amount"
                    }
                    type="number"
                    step=".01"
                    min="0"
                    name="amount"
                    max={x.amount}
                    required
                    defaultValue={x.amount}
                  />
                  <input
                    name="reason"
                    required
                    placeholder="Adjustment reason"
                  />
                  <button>
                    {x.status === "recovery_review"
                      ? "Record simulated recovery"
                      : "Simulate payout"}
                  </button>
                </form>
              )}
            </div>
          ))}
        </details>
      ) : null}
      {refunds?.map((x) => (
        <div className="row" key={x.id}>
          Order #{x.order_id} · ₹{x.amount}
          {x.item && (
            <>
              <span>
                Line {x.item}, {x.units} units
              </span>
              <button
                onClick={() =>
                  write("/refunds/" + x.id + "?restock=true", {}, "patch")
                }
              >
                Inspected, refund and restock
              </button>
            </>
          )}
          <button
            onClick={() =>
              write("/refunds/" + x.id + "?accept=false", {}, "patch")
            }
          >
            Reject return
          </button>
          <button onClick={() => write("/refunds/" + x.id, {}, "patch")}>
            Approve test refund
          </button>
        </div>
      ))}
      {pending &&
        Object.entries(pending).map(([kind, rows]) => (
          <div key={kind}>
            <h3>Pending {kind}</h3>
            {rows.map((x) => (
              <div className="row" key={x.id}>
                {x.name || x.title}
                <button
                  onClick={() =>
                    write("/admin/" + kind + "/" + x.id, {}, "patch")
                  }
                >
                  Approve
                </button>
                <button
                  onClick={() =>
                    write(
                      "/admin/" + kind + "/" + x.id + "?approve=false",
                      {},
                      "patch",
                    )
                  }
                >
                  Reject
                </button>
              </div>
            ))}
          </div>
        ))}
      {!admin && !seller && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            write(
              "/sellers",
              Object.fromEntries(new FormData(e.currentTarget)),
            );
          }}
        >
          <input placeholder="Store name" name="name" required />
          <button>Apply to sell</button>
        </form>
      )}
      {seller && <h3>Seller · {seller}</h3>}
      {inventory && (
        <>
          <details>
            <summary>List a product</summary>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = e.currentTarget;
                const payload = new FormData(f);
                const images = payload.getAll("file");
                payload.delete("file");
                const product = await write(
                  "/products",
                  Object.fromEntries(payload),
                );
                for (const image of images) {
                  if (image instanceof File && image.size) {
                    const photo = new FormData();
                    photo.append("file", image);
                    await write("/products/" + product.id + "/images", photo);
                  }
                }
                f.reset();
                notify("Sent for review");
              }}
            >
              {[
                "title",
                "description",
                "sku",
                "label",
                "stock",
                "price",
                "mrp",
              ].map((k) => (
                <input key={k} name={k} placeholder={k} required />
              ))}
              <select name="category">
                {categories?.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.parent
                      ? categories.find((y) => y.id === x.parent)?.name + " / "
                      : ""}
                    {x.name}
                  </option>
                ))}
              </select>
              <select name="brand">
                {brands?.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
              <label>
                Product photos, up to 5 MB each
                <input
                  type="file"
                  name="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                />
              </label>
              <button>Submit listing</button>
            </form>
          </details>
          {inventory
            .filter((x) => x.owned && x.status !== "deleted")
            .map((x) => (
              <details key={x.id}>
                <summary>Edit {x.title}</summary>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await write(
                      "/products/" + x.product,
                      {
                        category: x.category,
                        brand: x.brand,
                        specs: x.specs,
                        ...Object.fromEntries(new FormData(e.currentTarget)),
                      },
                      "put",
                    );
                    notify("Submitted for review");
                  }}
                >
                  <label>
                    Title
                    <input name="title" defaultValue={x.title} required />
                  </label>
                  <label>
                    Description
                    <input
                      name="description"
                      defaultValue={x.description}
                      required
                    />
                  </label>
                  <button>Submit changes</button>
                </form>
                <button
                  onClick={() => {
                    if (confirm("Remove this product from the catalog?"))
                      write("/products/" + x.product, {}, "delete");
                  }}
                >
                  Remove product
                </button>
              </details>
            ))}
          {inventory
            .filter((x) => x.status !== "deleted")
            .map((x) => (
              <form
                key={x.id + "-" + x.version}
                onSubmit={(e) => {
                  e.preventDefault();
                  write(
                    "/inventory/" + x.id,
                    {
                      ...Object.fromEntries(new FormData(e.currentTarget)),
                      version: x.version,
                    },
                    "put",
                  );
                }}
              >
                <b>
                  {x.title} · {x.status}
                </b>
                <div className="row">
                  <label>
                    Stock
                    <input
                      type="number"
                      name="stock"
                      defaultValue={x.available}
                    />
                  </label>
                  <label>
                    Price
                    <input name="price" defaultValue={x.price} />
                  </label>
                  <label>
                    MRP
                    <input name="mrp" defaultValue={x.mrp} />
                  </label>
                  <button>Update</button>
                </div>
              </form>
            ))}
        </>
      )}
      {shipments?.map((x) => (
        <div key={x.id}>
          #{x.order_id} · {x.address} · {x.status}
          {x.lines?.map((line) => (
            <p key={line.id}>
              {line.qty} x {line.title}
            </p>
          ))}
          {steps.includes(x.status) && x.status !== "DELIVERED" && (
            <button
              className="primary"
              onClick={() =>
                write(
                  "/shipments/" +
                    x.id +
                    "?status=" +
                    steps[steps.indexOf(x.status) + 1],
                  {},
                  "patch",
                )
              }
            >
              Advance to {steps[steps.indexOf(x.status) + 1]}
            </button>
          )}
        </div>
      ))}
    </>
  );
}
