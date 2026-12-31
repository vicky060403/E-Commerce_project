import { test, expect } from "@playwright/test";
test("buy from guest bag", async ({ page }) => {
  page.on("pageerror", (e) => console.log(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url());
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Add Arc Studio Headphones" }).click();
  await expect(page.getByText("Added to bag")).toBeVisible();
  await page.getByLabel("Bag", { exact: true }).click();
  await page.getByLabel("Coupon code").fill("hello10");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.getByText("HELLO10 applied")).toBeVisible();
  await page.getByRole("button", { name: "Remove coupon" }).click();
  await expect(page.getByText("HELLO10 applied")).toHaveCount(0);
  await page.getByText("Sign in to checkout").click();
  await page
    .getByPlaceholder("Email", { exact: true })
    .fill("buyer@morrow.example.com");
  await page
    .getByPlaceholder("Password", { exact: true })
    .fill("MorrowDemo42!");
  const merged = page.waitForResponse((response) =>
    response.url().endsWith("/api/v1/cart/merge"),
  );
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  expect((await merged).status()).toBe(200);
  await page
    .getByPlaceholder("Full delivery address and PIN")
    .fill("12 Maple Street, Bengaluru 560001");
  await page.getByText("Place order", { exact: false }).first().click();
  await page.route(
    "**/payments/*/start",
    (route) =>
      route.fulfill({
        json: { key: "rzp_test_fixture" },
      }),
    { times: 1 },
  );
  await page.route("https://checkout.razorpay.com/**", (route) =>
    route.abort(),
  );
  await page.getByText("Pay in test mode").first().click();
  await expect(page.getByText(/Checkout unavailable/)).toBeVisible();
  await page.getByText("Pay in test mode").first().click();
  await expect(page.getByText("Payment confirmed")).toBeVisible();
  await page.getByText("Payment activity", { exact: true }).first().click();
  await expect(page.getByText("Payment status: paid")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByText("Download invoice").first().click();
  expect((await download).suggestedFilename()).toMatch(/^invoice-/);
  await page.getByText("Cancel order").first().click();
  await expect(page.getByText(/#\d+ · CANCELLED/).first()).toBeVisible();
});
test("mobile search", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const input = page.getByPlaceholder("Search everyday goods");
  await input.fill("Daypack");
  await input.press("Enter");
  await expect(page.getByText("Field Daypack")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
});
