import { emailedLink, expect, newAccount, register, test } from "./helpers";

test("an email address is confirmed and a forgotten password is replaced", async ({ page }) => {
  const account = newAccount("Tara Bose", "Email Demo");
  await register(page, account);
  await expect(page.getByText(`Confirm ${account.email}`)).toBeVisible();
  await page.goto(await emailedLink(account.email, "verify-email"));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await page.getByRole("link", { name: "Go to your workspace" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Tara" })).toBeVisible();
  await expect(page.getByText(`Confirm ${account.email}`)).toHaveCount(0);
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();

  await page.getByRole("link", { name: /forgot/i }).click();
  await page.getByLabel("Email").fill(account.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await page.goto(await emailedLink(account.email, "reset-password"));
  await page.getByLabel("New password").fill("a-brand-new-password");
  await page.getByRole("button", { name: "Save new password" }).click();
  await page.getByRole("link", { name: "Log in" }).click();
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill("a-brand-new-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Tara" })).toBeVisible();
});
