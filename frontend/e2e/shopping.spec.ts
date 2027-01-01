import { test, expect } from "@playwright/test";
test("recommendations follow browsing history", async ({ page }) => {
  await page.goto("/product/1");
  const similar = page.getByRole("region", { name: "Similar Products" });
  const recent = page.getByRole("region", { name: "Recently Viewed" });
  await expect(recent).toHaveCount(0);
  await expect(similar.getByText("Arc Studio Headphones")).toHaveCount(0);
  await similar.getByRole("button", { name: "Next Similar Products" }).click();
  await expect(
    similar.getByRole("button", { name: "Previous Similar Products" }),
  ).toBeEnabled();
  await similar.locator("a").first().click();
  await expect(recent.locator("a")).toHaveCount(1);
  await expect(recent.locator("a")).toContainText("Arc Studio Headphones");
  const second = await page
    .locator(".product-page .grid h2")
    .first()
    .innerText();
  await recent.locator("a").first().click();
  await page.reload();
  await expect(recent.locator("a")).toHaveCount(1);
  await expect(recent.locator("a")).toContainText(second);
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
});

test("browse deals and isolate one cart line", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Offer Zone" }).first().click();
  await expect(page.getByRole("heading", { name: "Top Deals" })).toBeVisible();
  await expect(page.locator(".tiles a").first()).toBeVisible();
  await page.locator(".tiles a").first().click();
  await expect(page).toHaveURL(/product\/\d+\?offer=/);
  await page.goto("/");
  for (const index of [0, 1]) {
    const response = page.waitForResponse(
      (r) => r.request().method() === "PUT" && r.url().includes("/cart/"),
    );
    await page.locator(".buy:enabled").nth(index).click();
    expect((await response).ok()).toBeTruthy();
  }
  await page.getByLabel("Bag", { exact: true }).click();
  const items = page.locator(".cart-page article");
  await expect(items).toHaveCount(2);
  await items.first().getByText("Buy this now").click();
  await expect(items).toHaveCount(1);
  await page.getByText("View full cart").first().click();
  await expect(items).toHaveCount(2);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
