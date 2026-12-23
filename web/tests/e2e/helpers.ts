import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test as base, expect, type Page } from "@playwright/test";

export { expect };
export const PASSWORD = "correct-horse-battery";

/** Fails a test when a page logs an error or throws. */
export const test = base.extend<{ watch: (page: Page) => void }>({
  watch: [
    async ({}, run) => {
      const problems: string[] = [];
      await run((page) => {
        page.on("pageerror", (error) => problems.push(`${page.url()}: ${error.message}`));
        page.on("console", (message) => {
          if (message.type() === "error") problems.push(`${page.url()}: ${message.text()}`);
        });
      });
      expect(problems, "browser console errors").toEqual([]);
    },
    { auto: true },
  ],
  page: async ({ page, watch }, run) => {
    watch(page);
    await run(page);
  },
});

export type Account = { name: string; email: string; organization: string };

export function newAccount(name: string, organization: string): Account {
  return {
    name,
    email: `${name.split(" ")[0]}-${randomUUID()}@example.com`.toLowerCase(),
    organization,
  };
}

export async function register(page: Page, account: Account) {
  await page.goto("/register");
  await page.getByLabel("Your name").fill(account.name);
  await page.getByLabel("Organization").fill(account.organization);
  await page.getByLabel("Work email").fill(account.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /^Welcome, / })).toBeVisible();
}

export async function choose(page: Page, label: string, option: string) {
  await page.getByLabel(label, { exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

/** Fill a search-and-pick field such as Customer or Project. */
export async function pick(page: Page, label: string, name: string) {
  await page.getByRole("button", { name: `${label}: none` }).click();
  await page.getByPlaceholder(`Search ${label.toLowerCase()}s`).fill(name);
  await page.getByRole("option", { name }).click();
}

export function inDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export async function createCustomer(page: Page, name: string): Promise<string> {
  await page.goto("/customers");
  await page.getByRole("button", { name: "New customer" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill(name);
  await dialog.getByRole("button", { name: "Create customer" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  return page.url().split("/").at(-1)!;
}

/** The link in the newest development email of one kind to this address. */
export async function emailedLink(address: string, page: "verify-email" | "reset-password") {
  const folder = path.resolve(import.meta.dirname, "../../../.data/mail");
  let link: string | undefined;
  await expect
    .poll(() => {
      const messages = readdirSync(folder).sort().reverse();
      for (const file of messages) {
        const text = readFileSync(path.join(folder, file), "utf8");
        if (!text.includes(`To: ${address}`)) continue;
        link = new RegExp(`http\\S+/${page}#token=\\S+`).exec(text)?.[0];
        if (link) break;
      }
      return link;
    })
    .toBeTruthy();
  return link!;
}
