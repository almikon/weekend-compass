import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { geocodeSuccessV1, providerCasesV1 } from "../fixtures/providers-v1";

async function isolate(page: Page, response = providerCasesV1.success) {
  await page.route("**/api/profile", (route) => route.fulfill({ status: 401, json: { error: "Unauthorized" } }));
  await page.route("**/api/geocode**", (route) => route.fulfill({ json: { results: geocodeSuccessV1 } }));
  await page.route("**/api/search", (route) => route.fulfill({ json: response }));
  await page.route("**/api/analytics/events", (route) => route.fulfill({ status: 202, json: { accepted: true } }));
  await page.route("**/api/favorites**", (route) => route.fulfill({ status: 401, json: { error: "Unauthorized" } }));
}

test("successful search reaches a recommendation and route action", async ({ page }) => {
  await isolate(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Найти направление" }).click();
  await expect(page.getByRole("heading", { name: "Куда стоит поехать" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Cambridge" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Открыть маршрут/ })).toHaveAttribute("href", /^https:\/\/www\.openstreetmap\.org\/directions/);
});

test("combobox is operable from the keyboard", async ({ page }) => {
  await isolate(page);
  await page.goto("/");
  const city = page.getByRole("combobox", { name: "Откуда едем" });
  await city.fill("Lon");
  await expect(page.getByRole("option", { name: /London/ })).toBeVisible();
  await city.press("ArrowDown");
  await city.press("Enter");
  await expect(city).toHaveValue("London, England, United Kingdom");
});

test("empty and degraded responses remain honest and usable", async ({ page }) => {
  await isolate(page, providerCasesV1.empty);
  await page.goto("/");
  await page.getByRole("button", { name: "Найти направление" }).click();
  await expect(page.getByRole("heading", { name: "Подходящих направлений не найдено" })).toBeVisible();
  await page.unroute("**/api/search");
  await page.route("**/api/search", (route) => route.fulfill({ json: providerCasesV1.partial }));
  await page.getByRole("button", { name: "Найти направление" }).click();
  await expect(page.getByText("Маршрут приблизительный")).toBeVisible();
  await expect(page.getByText("Общие идеи — реальные места не проверены")).toBeVisible();
});

test("mobile layout has no horizontal overflow and keeps submit reachable", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"), "mobile projects only");
  await isolate(page);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Найти направление" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("@a11y critical page has no serious or critical axe violations", async ({ page }) => {
  await isolate(page);
  await page.goto("/");
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations.filter((item) => ["serious", "critical"].includes(item.impact ?? ""))).toEqual([]);
});
