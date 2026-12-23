import { createCustomer, expect, newAccount, PASSWORD, register, test } from "./helpers";

test("pages need a login, and login returns to the page", async ({ page }) => {
  const account = newAccount("Mina Das", "Return Demo");
  await register(page, account);
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/projects");
  await expect(page).toHaveURL(/\/login\?.*next=/);
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /password/i })).toBeVisible();
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/projects$/);
});

test("one organization cannot see another", async ({ page, browser }) => {
  await register(page, newAccount("Owner One", "First Org"));
  const customerId = await createCustomer(page, "Secret Customer");
  const organizationId = (await page.context().cookies()).find((c) => c.name === "nexora_org");
  const mine = await page.request.get("/api/backend/auth/me");
  const firstOrg = (await mine.json()).memberships[0].organization.id;
  expect(organizationId?.value ?? firstOrg).toBe(firstOrg);

  const context = await browser.newContext();
  const other = await context.newPage();
  await register(other, newAccount("Owner Two", "Second Org"));
  await other.goto(`/customers/${customerId}`);
  await expect(other.getByRole("alert").filter({ hasText: "could not be loaded" })).toBeVisible();
  await expect(other.getByText("Secret Customer")).toHaveCount(0);

  // Asking for the other organization directly, with a valid login of my own.
  for (const path of [
    "customers",
    `customers/${customerId}`,
    "dashboard",
    "members",
    "search?q=secret",
  ]) {
    const response = await other.request.get(`/api/backend/${path}`, {
      headers: { "X-Organization-Id": firstOrg },
    });
    expect(response.status(), path).toBe(404);
  }
  await context.close();
});

test("an invited viewer can read but not change", async ({ page, browser }) => {
  await register(page, newAccount("Lead Person", "Invite Demo"));
  await createCustomer(page, "Shared Customer");
  await page.goto("/team");
  await page.getByRole("button", { name: "Invite someone" }).click();
  const viewer = newAccount("Vera View", "");
  await page.getByLabel("Email", { exact: true }).fill(viewer.email);
  await page.getByLabel("Role", { exact: true }).click();
  await page.getByRole("option", { name: "Viewer" }).click();
  await page.getByRole("button", { name: "Create invitation" }).click();
  const link = await page.getByLabel("Invitation link").inputValue();

  const context = await browser.newContext();
  const guest = await context.newPage();
  await guest.goto(link);
  await expect(guest.getByText(/Invite Demo/).first()).toBeVisible();
  await guest.getByLabel("Your name").fill(viewer.name);
  await guest.getByLabel("Password").fill(PASSWORD);
  await guest.getByRole("button", { name: "Create account" }).click();
  await guest.getByRole("button", { name: "Join Invite Demo" }).click();
  await expect(guest.getByRole("heading", { name: "Welcome, Vera" })).toBeVisible();
  await expect(guest.getByRole("button", { name: "New commitment" })).toHaveCount(0);
  await guest.goto("/customers");
  await expect(guest.getByRole("link", { name: "Shared Customer" })).toBeVisible();
  await expect(guest.getByRole("button", { name: "New customer" })).toHaveCount(0);
  await context.close();
});
