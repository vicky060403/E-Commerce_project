import { test, expect } from "@playwright/test";

test("password recovery from sign in", async ({ page }) => {
  await page.goto("/account");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.getByLabel("Email address").fill("missing@example.com");
  await page.getByRole("button", { name: "Request password reset" }).click();
  await page.getByLabel("Reset token").fill("test-token");
  await page
    .getByLabel("New password", { exact: true })
    .fill("a-test-password");
  await page.getByLabel("Confirm new password").fill("another-password");
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Passwords must match");
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
});
