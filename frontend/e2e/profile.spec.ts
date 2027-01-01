import { test, expect } from "@playwright/test";

test("account sections and order filters", async ({ page }) => {
  await page.goto("/account");
  await page
    .getByPlaceholder("Email", { exact: true })
    .fill("buyer@morrow.example.com");
  await page
    .getByPlaceholder("Password", { exact: true })
    .fill("MorrowDemo42!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/bag");
  await page.goto("/account/addresses");
  await page.getByRole("button", { name: "Add a new address" }).click();
  const form = page.locator(".address-book form");
  await form.getByLabel("Full name").fill("Address Test");
  await form.getByLabel("Mobile number").fill("9000000000");
  await form.getByLabel("Street address").fill("45 Sample Lane");
  await form.getByLabel("City or district").fill("Pune");
  await form.getByLabel("State or union territory").fill("Maharashtra");
  await form.getByLabel("PIN code").fill("411001");
  await form.getByLabel("Work").check();
  await form.getByText("Save address").click();
  const card = page
    .locator(".address-card")
    .filter({ hasText: "Address Test" })
    .first();
  await expect(card).toContainText("Work");
  await card.getByLabel("Address options").click();
  await card.getByText("Edit").click();
  await form.getByLabel("Street address").fill("46 Sample Lane");
  await form.getByText("Save address").click();
  await expect(card).toContainText("46 Sample Lane");
  await page.reload();
  await expect(card).toContainText("46 Sample Lane");
  await card.getByLabel("Address options").click();
  page.once("dialog", (d) => d.accept());
  await card.getByText("Delete").click();
  await expect(card).toHaveCount(0);
  await page.getByLabel("Account", { exact: true }).click();
  await expect(page.getByLabel("First name")).toBeDisabled();
  await page.getByRole("button", { name: "Edit", exact: true }).first().click();
  await expect(page.getByLabel("First name")).toBeEnabled();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [label, url] of [
      ["My Profile", "account"],
      ["Saved Addresses", "account/addresses"],
      ["Coupons", "account/coupons"],
      ["Wishlist", "saved"],
      ["Notifications", "account/notifications"],
      ["Help Centre", "account/help"],
      ["Orders", "orders"],
    ]) {
      const button = page.getByLabel("Profile options");
      if ((await button.getAttribute("aria-expanded")) === "false")
        await button.click();
      await page
        .locator(".pop")
        .getByRole("link", { name: label, exact: true })
        .click();
      await expect(page).toHaveURL(new RegExp("/" + url + "$"));
      await expect(
        page.locator(url === "orders" ? ".order-page" : ".profile-content"),
      ).toBeVisible();
      if (url === "orders")
        await expect(page.getByText("Loading orders...")).toHaveCount(0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      if (process.env.PROFILE_PREVIEW === "1")
        await page.screenshot({
          path:
            "test-results/profile-" +
            width +
            "-" +
            url.replace("/", "-") +
            ".png",
        });
    }
    await page
      .getByPlaceholder("Search your orders here")
      .fill("nonexistent-product-xyz");
    await page.getByRole("button", { name: "Search Orders" }).click();
    await expect(
      page.getByText("No orders match these filters."),
    ).toBeVisible();
    const cancelled = page.getByLabel("Cancelled", { exact: true });
    await cancelled.click();
    await expect(cancelled).toBeChecked();
    await expect(page).toHaveURL(/filter=Cancelled/);
    await page.getByText("Clear all", { exact: true }).click();
    await expect(
      page.getByLabel("Cancelled", { exact: true }),
    ).not.toBeChecked();
  }
});
