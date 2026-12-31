import { test, expect } from "@playwright/test";
test("catalog recovers from an unavailable API", async ({ page }) => {
  let failed = false;
  await page.route("**/api/v1/products?**", (route) => {
    if (failed) return route.continue();
    failed = true;
    return route.fulfill({
      status: 503,
      json: { detail: "Temporarily unavailable" },
    });
  });
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText(
    "Could not load the collection",
  );
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByRole("button", { name: "Add Arc Studio Headphones" }),
  ).toBeVisible();
});
test("mobile bag distinguishes a failed request from an empty cart", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.route("**/api/v1/cart", (route) => route.abort());
  await page.goto("/bag");
  await expect(page.getByRole("alert")).toContainText(
    "Could not load your bag",
  );
  await page.unroute("**/api/v1/cart");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByText("Your bag is empty.", { exact: false }),
  ).toBeVisible();
});
