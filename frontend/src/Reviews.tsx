import { useState } from "react";
import { Star } from "lucide-react";
import { Link } from "react-router-dom";
import { notify, write, useMe, type Product } from "./service";

type Review = { rating: number; body: string };
// Indexed by the demo SKU suffix. Never persisted or included in customer averages.
const examples: [number, string][] = [
  [
    5,
    "The cushions stay comfortable through a full album. Vocals sound clear even at low volume.",
  ],
  [
    4,
    "The shade casts a soft pool of light. Better for a bedside table than a large desk.",
  ],
  [
    5,
    "The shoulder straps sit flat and the front pocket keeps my keys within reach.",
  ],
  [4, "Easy to read outdoors. The pale band picks up marks fairly quickly."],
  [
    4,
    "Clear voices for podcasts in the kitchen. Bass is lighter in a large room.",
  ],
  [5, "The rounded handle fits three fingers and the glaze feels smooth."],
  [4, "Roomy enough for groceries, though a small inside pocket would help."],
  [5, "Compact enough for walks and quick to pull out for street photos."],
  [
    4,
    "The case slips into a small pocket. The glossy finish shows fingerprints.",
  ],
  [5, "A single eucalyptus stem looks great against the warm terracotta."],
  [
    5,
    "Fits two changes of clothes and a pair of shoes without straining the zip.",
  ],
  [4, "The rounded keys took a day to get used to. The space bar feels solid."],
  [4, "The tuning dial turns smoothly and the lettering is easy to see."],
  [5, "The second hand is quiet enough for a bedroom."],
  [
    4,
    "The loop is handy on hikes. A wider opening would make cleaning easier.",
  ],
  [5, "The curved grip feels natural and the wheel scrolls smoothly."],
  [
    4,
    "Voices sound crisp on calls, but the stand can pick up desk vibrations.",
  ],
  [5, "The high handle leaves plenty of space for an oven mitt."],
  [4, "The snap stays shut with four cards. Coins make the fold bulky."],
  [5, "The frame stands firmly on a narrow shelf and photos look sharp."],
  [
    4,
    "The upper feels airy and the heel has plenty of cushioning. The fit is snug.",
  ],
  [
    5,
    "The white strap pairs well with the dark face and feels light on the wrist.",
  ],
  [
    4,
    "The large trackpad is great for editing. A few more ports would be useful.",
  ],
  [5, "The nose pads keep these in place and the thin frames feel very light."],
  [4, "A warm floral scent that softens after the first hour."],
  [
    5,
    "The flash works well for indoor portraits. Watching the prints develop is fun.",
  ],
  [4, "The padding blocks out some room noise, though the cups get warm."],
  [5, "The quilting holds its shape and the chain sits neatly on my shoulder."],
  [4, "The scent starts strong and settles into a softer evening fragrance."],
  [
    4,
    "The low keys make typing quiet. I miss a separate number pad for spreadsheets.",
  ],
  [
    5,
    "Pencil lines erase cleanly and the unlined pages leave room for diagrams.",
  ],
  [5, "The wide rims leave enough space for pouring a latte pattern."],
];
function example(item: Product) {
  if (!item.demo_catalog || item.review_count || !/^M-\d+$/.test(item.sku))
    return;
  return examples[Number(item.sku.slice(2))];
}
export function Score({ item }: { item: Product }) {
  const sample = example(item);
  const score = sample?.[0] ?? item.rating;
  return (
    <span className="product-score">
      {score ? (
        <>
          <b>{Number(score).toFixed(1)} ★</b>
          {sample
            ? "Sample review"
            : item.review_count +
              " review" +
              (item.review_count === 1 ? "" : "s")}
        </>
      ) : (
        "No reviews yet"
      )}
    </span>
  );
}
export function Reviews({
  item,
  reviews,
}: {
  item: Product;
  reviews: Review[];
}) {
  const me = useMe();
  const [stars, rate] = useState(0);
  const [busy, setBusy] = useState(false);
  const sample = !reviews.length && example(item);
  const rows = sample ? [{ rating: sample[0], body: sample[1] }] : reviews;
  return (
    <section className="feedback">
      <h3>Ratings &amp; reviews</h3>
      <Score item={item} />
      {rows.map((review, i) => (
        <div className="opinion" key={i}>
          <strong aria-label={review.rating + " out of 5"}>
            {"★".repeat(review.rating)}
            {"☆".repeat(5 - review.rating)}
          </strong>
          <small>{sample ? "Sample review" : "Verified purchase"}</small>
          <p>{review.body}</p>
        </div>
      ))}
      <h4>Rate this product</h4>
      <small>Only buyers with a delivered order can submit a review.</small>
      {me ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const body = String(new FormData(form).get("body")).trim();
            if (!body) {
              notify("Please write a review.");
              return;
            }
            setBusy(true);
            try {
              await write("/reviews/" + item.product, { rating: stars, body });
              form.reset();
              rate(0);
              notify("Review saved");
            } finally {
              setBusy(false);
            }
          }}
        >
          <div role="group" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                type="button"
                aria-pressed={stars === n}
                aria-label={n + " out of 5 stars"}
                key={n}
                onClick={() => rate(n)}
              >
                <Star fill={n <= stars ? "currentColor" : "none"} />
              </button>
            ))}
          </div>
          <textarea
            name="body"
            aria-label="Your review"
            placeholder="What did you like or dislike?"
            maxLength={2000}
            required
          />
          <button className="primary" disabled={!stars || busy}>
            {busy ? "Saving…" : "Submit review"}
          </button>
        </form>
      ) : (
        <Link to="/account">Sign in to review</Link>
      )}
    </section>
  );
}
