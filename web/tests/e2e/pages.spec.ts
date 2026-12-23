import AxeBuilder from "@axe-core/playwright";
import { createCustomer, expect, newAccount, register, test } from "./helpers";

const PAGES = [
  "overview",
  "customers",
  "projects",
  "commitments",
  "documents",
  "notifications",
  "team",
  "settings",
  "settings?tab=profile",
  "settings?tab=security",
];

for (const colorScheme of ["light", "dark"] as const) {
  test(`every page is accessible and fits a phone (${colorScheme})`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((theme) => localStorage.setItem("theme", theme), colorScheme);
    for (const path of ["login", "register", "forgot-password"]) {
      await page.goto(`/${path}`);
      expect.soft((await new AxeBuilder({ page }).analyze()).violations, path).toEqual([]);
    }
    await register(page, newAccount("Page Check", "Layout Demo"));
    const customer = await createCustomer(page, "A customer with a fairly long name for one line");
    for (const path of [...PAGES, `customers/${customer}`]) {
      for (const width of [1280, 375]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/${path}`);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect
          .soft(
            violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`),
            `${path} at ${width}px`,
          )
          .toEqual([]);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect.soft(overflow, `${path} at ${width}px scrolls sideways`).toBeLessThanOrEqual(0);
      }
    }
  });
}
