import AxeBuilder from "@axe-core/playwright";
import { expect, newAccount, register, test } from "./helpers";

test("the public page explains the product and leads into the app", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/^Nexora AI: /);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /customers/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index, follow");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /^http/);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.evaluate((theme) => localStorage.setItem("theme", theme), colorScheme);
    await page.reload();
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 800 });
      expect
        .soft((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id))
        .toEqual([]);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect.soft(overflow).toBeLessThanOrEqual(0);
    }
  }

  await page.getByRole("banner").getByRole("link", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  await page.goBack();
  await page.getByRole("link", { name: "Create your workspace" }).click();
  await expect(page.getByRole("heading", { name: "Create your workspace" })).toBeVisible();

  await register(page, newAccount("Lina Paul", "Landing Demo"));
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  await page.goto("/");
  await page.getByRole("link", { name: "Open workspace" }).first().click();
  await expect(page.getByRole("heading", { name: "Welcome, Lina" })).toBeVisible();
});

test("search engines and browsers get their files", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Sitemap: http://localhost:3010/sitemap.xml");
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/register</loc>");
  for (const file of [
    "/favicon.ico",
    "/icon.svg",
    "/apple-icon.png",
    "/manifest.webmanifest",
    "/icon-192.png",
    "/icon-512.png",
    "/opengraph-image.png",
  ]) {
    expect((await request.get(file)).status(), file).toBe(200);
  }
});
