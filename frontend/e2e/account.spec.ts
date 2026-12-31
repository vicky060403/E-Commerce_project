import { test, expect } from "@playwright/test";
for (const role of ["fern", "admin"]) {
  test(role + " account dashboard", async ({ page }) => {
    await page.goto("/account");
    await page
      .getByPlaceholder("Email", { exact: true })
      .fill(role + "@morrow.example.com");
    await page
      .getByPlaceholder("Password", { exact: true })
      .fill("MorrowDemo42!");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL("**/bag");
    await page.getByLabel("Account", { exact: true }).click();
    await page.getByText("Profile and security").click();
    await expect(
      page.getByRole("button", { name: "Revoke session" }).first(),
    ).toBeVisible();
    if (role === "fern") {
      await expect(page.getByText("Registered users")).toHaveCount(0);
      await page.getByText("Edit Arc Studio Headphones").click();
      await expect(
        page.getByRole("button", { name: "Submit changes" }).first(),
      ).toBeVisible();
    } else {
      await expect(page.getByText("Pending products")).toBeVisible();
      await page.getByText("Registered users").click();
      await page
        .getByPlaceholder("Name or email")
        .fill("buyer@morrow.example.com");
      await page.getByRole("button", { name: "Search users" }).click();
      await expect(
        page.getByText("buyer@morrow.example.com", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Deactivate", exact: true }),
      ).toHaveCount(1);
      await page.getByText("Registered users").click();
    }
    await page.getByText("Sign out everywhere").click();
    await expect(page.getByLabel("Account", { exact: true })).toContainText(
      "Sign in",
    );
  });
}
