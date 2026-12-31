import { test, expect } from "@playwright/test";
test("browse the expanded collection and explore the store", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("article")).toHaveCount(20);
  await page.getByLabel("Next feature").click();
  await expect(page.getByRole("heading", { name: /Light up/ })).toBeVisible();
  await page.getByLabel("Maximum price").selectOption("1000");
  await expect(page.locator("article")).toHaveCount(4);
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
