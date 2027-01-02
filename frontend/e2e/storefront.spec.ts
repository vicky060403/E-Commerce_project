import { test, expect } from "@playwright/test";
test("photographed products and demo ratings", async ({ page }) => {
  await page.goto("/");
  const photos = page.locator('article img[src^="/art/photo-"]');
  await expect(photos).toHaveCount(12);
  await expect
    .poll(() =>
      photos.evaluateAll((images) =>
        images.every((image) => (image as HTMLImageElement).naturalWidth > 0),
      ),
    )
    .toBe(true);
  await expect(page.locator("article .product-score b")).toHaveCount(32);
  await page.getByRole("button", { name: "Fashion", exact: true }).click();
  await expect(page.locator("article")).toHaveCount(2);
  await page.getByAltText("Stride Running Shoes", { exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Ratings & reviews" }),
  ).toBeVisible();
  await expect(page.locator(".opinion")).toContainText("Sample review");
  await expect(page.getByText("Sign in to review")).toBeVisible();
});
test("Morrow toggles the theme without leaving the current page", async ({
  page,
}) => {
  await page.goto("/account");
  const logo = page.getByRole("button", { name: "Morrow dark mode" });
  await expect(logo).toHaveAttribute("aria-pressed", "false");
  await logo.click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.locator("#root")).toHaveCSS(
    "background-color",
    "rgb(16, 21, 30)",
  );
  await page.reload();
  await expect(logo).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Home", exact: true })
    .click();
  await expect(page.getByText("Shop the collection")).toBeVisible();
  await page.setViewportSize({ width: 360, height: 780 });
  await logo.click();
  await expect(logo).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("html")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
});
test("marketplace header and recently viewed products", async ({ page }) => {
  page.setDefaultTimeout(10000);
  await page.goto("/");
  await page.getByRole("button", { name: /Select delivery location/ }).click();
  await page.getByLabel("Delivery PIN").fill("560001");
  await page.getByText("Save location").click();
  await expect(page.getByText("560001")).toBeVisible();
  const options = page.getByLabel("Profile options");
  await options.click();
  await expect(options).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "Coupons", exact: true }).click();
  await expect(page.getByRole("dialog").getByText("HELLO10")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.locator(".deals a").first().click();
  await expect(
    page.getByRole("heading", { name: "Ridge Weekender" }),
  ).toBeVisible();
  await page
    .locator(".product-path")
    .getByRole("link", { name: "Home", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Still looking for these?" }),
  ).toBeVisible();
});
test("browse the expanded collection and explore the store", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("article")).toHaveCount(32);
  await page.getByLabel("Next feature").click();
  await expect(page.getByRole("heading", { name: /Light up/ })).toBeVisible();
  await page.getByLabel("Maximum price").selectOption("1000");
  await expect(page.locator("article")).toHaveCount(6);
  await page.getByRole("button", { name: "Carry", exact: true }).click();
  await expect(page.locator("article")).toHaveCount(2);
  await page.setViewportSize({ width: 360, height: 780 });
  for (const [link, heading] of [
    ["About Us", "Meet the shops"],
    ["Contact Us", "Message the team"],
    ["Sign up", "Create account"],
    ["Home", "Shop the collection"],
  ]) {
    await page
      .getByRole("navigation")
      .getByRole("link", { name: link, exact: true })
      .click();
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(360);
  }
});
