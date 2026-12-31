import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { geocodeSuccessV1, providerCasesV1 } from "../fixtures/providers-v1";

async function isolate(page: Page, response = providerCasesV1.success, seedConsent = true) {
  if (seedConsent) await page.addInitScript(() => localStorage.setItem("weekend-compass.consent", JSON.stringify({ version: "2026-07-22.v1", analytics: false, decidedAt: "2026-07-22T00:00:00Z" })));
  await page.route("**/api/profile", (route) => route.fulfill({ status: 401, json: { error: "Unauthorized" } }));
  await page.route("**/api/auth/get-session", (route) => route.fulfill({ json: null }));
  await page.route("**/api/geocode**", (route) => route.fulfill({ json: { results: geocodeSuccessV1 } }));
  await page.route("**/api/search", (route) => route.fulfill({ json: response }));
  await page.route("**/api/analytics/events", (route) => route.fulfill({ status: 202, json: { accepted: true } }));
  await page.route("**/api/favorites**", (route) => route.fulfill({ status: 401, json: { error: "Unauthorized" } }));
}

async function isolateAccount(page: Page) {
  const now = new Date().toISOString();
  let sessions = [{ token: "session-current", createdAt: now, updatedAt: now, expiresAt: now }, { token: "session-other", createdAt: now, updatedAt: now, expiresAt: now }];
  await page.route("**/api/account/security", (route) => route.fulfill({ json: { account: { name: "Путешественник", email: "tr****@example.test", emailVerified: true, createdAt: now }, hasPassword: true, googleConfigured: true, passkeyEnabled: true, twoFactorAvailable: true, twoFactorEnabled: false } }));
  await page.route("**/api/profile", (route) => route.fulfill({ json: { preferences: { transport: "any", maxTravelMinutes: 180, maxDistanceKm: 150, activities: ["nature"], minimumTemperature: 14, maximumRainProbability: 35, maximumWindSpeed: 35 } } }));
  await page.route("**/api/auth/get-session", (route) => route.fulfill({ json: { session: { token: "session-current", createdAt: now, updatedAt: now, expiresAt: now }, user: { name: "Путешественник", email: "traveler@example.test" } } }));
  await page.route("**/api/auth/list-sessions", (route) => route.fulfill({ json: sessions }));
  await page.route("**/api/auth/revoke-other-sessions", (route) => { sessions = sessions.filter((session) => session.token === "session-current"); return route.fulfill({ json: { status: true } }); });
  await page.route("**/api/auth/list-accounts", (route) => route.fulfill({ json: [{ id: "credential-record", providerId: "credential", accountId: "hidden-owner", userId: "hidden-user", createdAt: now, updatedAt: now }, { id: "google-record", providerId: "google", accountId: "hidden-google-subject", userId: "hidden-user", createdAt: now, updatedAt: now }] }));
  await page.route("**/api/auth/passkey/list-user-passkeys", (route) => route.fulfill({ json: [{ id: "passkey-record", name: "Телефон", createdAt: now }] }));
}

test("successful search reaches a recommendation and route action", async ({ page }) => {
  await isolate(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Найти направление" }).click();
  await expect(page.getByRole("heading", { name: "Куда стоит поехать" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Cambridge" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Открыть маршрут/ })).toHaveAttribute("href", /^https:\/\/www\.openstreetmap\.org\/directions/);
});

test("MapLibre renders the search result with a local style", async ({ page }) => {
  await isolate(page);
  await page.route("https://tiles.openfreemap.org/**", route => route.fulfill({
    json: { version: 8, sources: {}, layers: [{ id: "background", type: "background" }] },
  }));
  await page.goto("/");
  test.skip(!await page.evaluate(() => Boolean(document.createElement("canvas").getContext("webgl2"))), "WebGL2 required");
  await page.getByRole("button", { name: "Найти направление" }).click();
  await page.getByRole("button", { name: "Показать карту" }).click();
  const map = page.getByRole("region", { name: /Интерактивная карта/ });
  await expect(map.getByRole("button", { name: "Выбрать направление Cambridge" })).toBeVisible({ timeout: 15_000 });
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

test("legal links, consent withdrawal and geolocation disclosure work", async ({ page }) => {
  let analyticsCalls = 0;
  await page.addInitScript(() => { Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition: () => { (window as unknown as { geoCalls: number }).geoCalls = ((window as unknown as { geoCalls?: number }).geoCalls ?? 0) + 1; } } }); });
  await isolate(page, providerCasesV1.success, false);
  await page.route("**/api/analytics/events", (route) => { analyticsCalls += 1; return route.fulfill({ status: 202, json: { accepted: true } }); });
  await page.goto("/");
  await expect(page.getByText(/После нажатия браузер запросит координаты/)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { geoCalls?: number }).geoCalls ?? 0)).toBe(0);
  await page.getByRole("button", { name: "Только необходимое" }).click();
  await page.getByRole("button", { name: "Найти направление" }).click();
  await page.getByRole("button", { name: "Выбрано на карте" }).click();
  expect(analyticsCalls).toBe(0);
  await page.getByRole("button", { name: "Настройки приватности" }).click();
  await page.getByRole("button", { name: "Разрешить аналитику" }).click();
  await page.getByRole("button", { name: "Выбрано на карте" }).click();
  await expect.poll(() => analyticsCalls).toBeGreaterThan(0);
  await expect(page.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
  await page.getByRole("button", { name: "Использовать геолокацию" }).click();
  expect(await page.evaluate(() => (window as unknown as { geoCalls?: number }).geoCalls ?? 0)).toBe(1);
});

test("private pages return a guest to sign-in and keyboard navigation works", async ({ page }) => {
  await page.route("**/api/favorites", route => route.fulfill({ status: 401 }));
  await page.route("**/api/history?*", route => route.fulfill({ status: 401 }));
  await page.goto("/saved");
  await expect(page).toHaveURL(/\/auth\?next=\/saved$/);
  await page.getByRole("link", { name: /Забыли пароль/ }).press("Enter");
  await expect(page).toHaveURL(/\/auth\/forgot-password/);
});

test("auth page offers Google and email/password without unsafe redirect", async ({ page }) => {
  let payload: Record<string, unknown> | null = null;
  await page.route("**/api/auth/sign-in/email", async (route) => {
    payload = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({ status: 401, json: { error: "invalid credentials" } });
  });
  await page.goto("/auth?next=%2Fsaved");
  await expect(page.getByRole("button", { name: "Продолжить с Google" })).toBeVisible();
  await page.getByLabel("Электронная почта").fill("traveler@example.com");
  await page.getByLabel("Пароль").fill("long-test-password");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page.locator(".auth-alert")).toContainText("Неверная почта или пароль");
  expect(payload).toEqual(expect.objectContaining({ email: "traveler@example.com", password: "long-test-password", callbackURL: "/saved" }));
  await page.getByRole("tab", { name: "Регистрация" }).click();
  await expect(page.getByLabel("Имя")).toBeVisible();
  await expect(page.getByLabel("Пароль")).toHaveAttribute("autocomplete", "new-password");
});

test("account recovery and deletion screens remain usable on mobile", async ({ page }) => {
  await page.goto("/auth/reauth?next=%2Fprofile%23security");
  await expect(page.getByRole("heading", { name: "Подтвердите, что это вы" })).toBeVisible();
  await expect(page.getByLabel("Текущий пароль")).toHaveAttribute("autocomplete", "current-password");
  await page.goto("/profile/delete");
  await expect(page.getByRole("heading", { name: "Удалить аккаунт" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Удалить аккаунт навсегда" })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth));
});

test("password sign-in requiring 2FA reaches the challenge", async ({ page }) => {
  await page.route("**/api/auth/sign-in/email", (route) => route.fulfill({ json: { twoFactorRedirect: true } }));
  await page.goto("/auth?next=%2Fsaved");
  await page.getByLabel("Электронная почта").fill("traveler@example.com");
  await page.getByLabel("Пароль").fill("long-test-password");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page).toHaveURL(/\/auth\/2fa\?next=%2Fsaved/);
});

test("account center shows safe login methods without provider identifiers", async ({ page }) => {
  await isolateAccount(page);
  await page.goto("/profile#methods");
  await expect(page.getByRole("heading", { name: "Способы входа", exact: true }).first()).toBeVisible();
  await expect(page.getByText("Google", { exact: true })).toBeVisible();
  await expect(page.getByText("Пароль", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Отключить" })).toHaveCount(2);
  await expect(page.locator("body")).not.toContainText("hidden-google-subject");
  await expect(page.getByRole("button", { name: "Добавить ключ доступа" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Настроить 2FA" })).toBeVisible();
  await page.getByRole("button", { name: "Выйти на остальных устройствах" }).click();
  await expect(page.locator("#security").getByRole("status")).toContainText("Остальные сеансы завершены");
  await expect(page.getByText(/Другая сессия/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth));
});

test("two-factor challenge accepts TOTP and keeps the safe destination", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("weekend-compass.auth-next", "/saved"));
  await page.route("**/api/auth/two-factor/verify-totp", (route) => route.fulfill({ json: { status: true, token: "safe-session" } }));
  await page.goto("/auth/2fa");
  await page.getByLabel("Шестизначный код").fill("123456");
  await page.getByRole("button", { name: "Проверить" }).click();
  await expect(page).toHaveURL(/\/saved$/);
});

test("@a11y auth page has no serious or critical axe violations", async ({ page }) => {
  await page.goto("/auth");
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations.filter((item) => ["serious", "critical"].includes(item.impact ?? ""))).toEqual([]);
});

test("@a11y account recovery screens have no serious or critical axe violations", async ({ page }) => {
  await page.goto("/auth/reauth?next=%2Fprofile");
  let result = await new AxeBuilder({ page }).analyze();
  expect(result.violations.filter((item) => ["serious", "critical"].includes(item.impact ?? ""))).toEqual([]);
  await page.goto("/profile/delete");
  result = await new AxeBuilder({ page }).analyze();
  expect(result.violations.filter((item) => ["serious", "critical"].includes(item.impact ?? ""))).toEqual([]);
  await page.goto("/auth/2fa");
  result = await new AxeBuilder({ page }).analyze();
  expect(result.violations.filter((item) => ["serious", "critical"].includes(item.impact ?? ""))).toEqual([]);
});

test("@a11y account center has no serious or critical axe violations", async ({ page }) => {
  await isolateAccount(page);
  await page.goto("/profile");
  await expect(page.getByText("Google", { exact: true })).toBeVisible();
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations.filter((item) => ["serious", "critical"].includes(item.impact ?? ""))).toEqual([]);
});
