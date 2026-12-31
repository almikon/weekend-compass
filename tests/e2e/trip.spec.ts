import { chromium, expect, test, type Page } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { loadCatalog } from "../../lib/catalog/catalog";
import { planTrips, type TripInput } from "../../lib/trip/plan";
import { publicationDraft, publish, readPublication, revokePublication } from "../../lib/trip/publication";
import { MemoryCache } from "../../lib/cache/cache-port";

test.use({ trace: "off" });
test.setTimeout(90000);

async function enter(page: Page, walk = false, rain = false) {
  await page.route("https://tiles.openfreemap.org/**", route => route.fulfill({
    json: { version: 8, sources: {}, layers: [{ id: "background", type: "background" }] },
  }));
  const catalog = await loadCatalog("lib/catalog/fixtures");
  const place = catalog.destinations[0].places[0];
  place.entrance = { latitude: 55.67, longitude: 37.34 };
  place.parking = { latitude: 55.68, longitude: 37.33 };
  place.minimumAge = 0;
  await page.route("**/api/trip", async route => {
    const input: TripInput = route.request().postDataJSON();
    place.schedule!.exceptions[input.date] = [{ open: "10:00", close: "16:00" }];
    if (rain) {
      place.setting = "outdoor";
      const museum = structuredClone(catalog.destinations[0]);
      museum.destination.name = "Учебный музей";
      Object.assign(museum.places[0], { id: "museum", name: "Зал истории", setting: "indoor" });
      catalog.destinations[1] = museum;
    }
    if (walk) catalog.destinations[0].places[1] = {
      ...place, id: "scenic-stop", name: "Смотровая площадка", parking: null,
      walkFrom: { placeId: place.id, minutes: 10, returnMinutes: 20 },
    };
    const result = await planTrips(input, catalog, {
      estimate: async () => ({ durationMinutes: 45, distanceKm: 40, source: "routing-provider" }),
    }, async () => rain ? { utcOffsetSeconds: 10800, days: [], hours: [{
      localTime: `${input.date}T11:00`, precipitation: 1, rainProbability: 75,
      temperature: null, windSpeed: null, cloudCover: null, weatherCode: null,
    }] } : null);
    for (const plan of result.plans) plan.draft = publicationDraft(plan, input.date, "test", "test");
    await route.fulfill({ json: result });
  });
  // Each scenario gets its own browser profile. Exercise the rate-limited form separately.
  await page.context().addCookies([{ name: "wc-trip", value: "playwright-only".repeat(3),
    url: "http://127.0.0.1:3100/", httpOnly: true, sameSite: "Strict" }]);
  await page.goto("/trip");
  await expect(page.getByLabel("Дата поездки", { exact: true })).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole("heading", { name: "Когда выезжаем?" })).toBeFocused();
}

test("missing, removed and expired invitations cannot open the wizard or plan via API", async ({ page, baseURL }) => {
  for (const value of ["", "removed-test".repeat(3), "expired-test".repeat(3)]) {
    await page.context().clearCookies();
    if (value) await page.context().addCookies([{ name: "wc-trip", value, url: baseURL!, httpOnly: true }]);
    await page.goto("/trip");
    await expect(page.getByLabel("Код приглашения")).toBeVisible();
    await expect(page.getByLabel("Дата поездки", { exact: true })).toHaveCount(0);
    const response = await page.request.post("/api/trip", { headers: { origin: baseURL! }, data: {} });
    expect(response.status()).toBe(403);
    expect(new URL(page.url()).search).toBe("");
    if (value) expect(await page.content()).not.toContain(value);
  }
});

test("invitation form denies an invalid code and grants guest access without a URL token", async ({ page }) => {
  await page.goto("/trip");
  const field = page.getByLabel("Код приглашения");
  await field.fill("invalid");
  await page.getByRole("button", { name: "Продолжить" }).click();
  await expect(page.getByText(/Проверьте код/)).toBeVisible();
  await field.fill("playwright-only".repeat(3));
  await page.getByRole("button", { name: "Продолжить" }).click();
  await expect(page.getByLabel("Дата поездки", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/trip$/);
  const cookie = (await page.context().cookies()).find(c => c.name === "wc-trip");
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Strict" });
  expect(await page.evaluate(() => document.cookie)).not.toContain("wc-trip");
  const response = await page.request.post("/api/trip", { headers: { origin: new URL(page.url()).origin }, data: {} });
  expect(response.status()).toBe(400);
});

async function choose(page: Page) {
  await enter(page);
  await page.getByRole("button", { name: "Найти для одного" }).press("Enter");
  await page.getByRole("button", { name: "Выбрать: Учебный парк" }).click();
}

test("opens an indoor backup from a rainy walk and returns to the results", async ({ page }) => {
  await enter(page, false, true);
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Настроить поездку");
  await click("Далее");
  await click("Не важно");
  await page.getByLabel("В дождь предпочитаю помещения").check();
  await click("Найти поездки");
  await expect(page.locator("article h3").first()).toHaveText("Учебный музей");
  await expect(page.getByText("10:00–10:45 · Учебная тропа")).toBeVisible();
  await click("Выбрать: Учебный парк");
  await click("Открыть запасную программу: Учебный музей");
  await expect(page.getByRole("heading", { name: "Учебный музей" })).toBeFocused();
  await expect(page.getByText("1. Зал истории · до 10:45")).toBeVisible();
  await expect(page.getByText("Возвращение домой")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await click("← Назад");
  await expect(page.getByRole("heading", { name: "Куда поедем?" })).toBeFocused();
});

test("selects the new estate with its verified parking tariff", async ({ page }) => {
  await enter(page);
  const catalog = await loadCatalog("catalog");
  catalog.destinations = catalog.destinations.filter(g => g.slug === "arkhangelskoe");
  await page.route("**/api/trip", async route => {
    const input = route.request().postDataJSON();
    const result = await planTrips({ ...input, date: "2027-01-03" }, catalog, {
      estimate: async from => from.latitude === input.origin.latitude
        ? { durationMinutes: 31, distanceKm: 26.3, source: "routing-provider" }
        : { durationMinutes: 29, distanceKm: 25.2, source: "routing-provider" },
    }, async () => null);
    await route.fulfill({ json: result });
  });
  await page.getByRole("button", { name: "Найти для одного" }).click();
  await page.getByRole("button", { name: "Выбрать: Архангельское" }).click();
  await expect(page.getByText("13:44", { exact: true })).toBeVisible();
  await expect(page.getByText("500 ₽", { exact: true })).toBeVisible();
});

test("orders a walking stop after the main visit on the timeline and map", async ({ page }) => {
  await enter(page, true);
  await page.getByRole("button", { name: "Найти для одного" }).click();
  await page.getByRole("button", { name: "Выбрать: Учебный парк" }).click();
  await expect(page.getByText("Пешком ≈ 10 мин и 15 мин в запасе")).toBeVisible();
  await expect(page.getByText("2. Смотровая площадка · до 11:55")).toBeVisible();
  if (await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2"))) {
    await page.getByRole("button", { name: "Приблизить остановки" }).click();
    await expect(page.getByRole("img", { name: "2. Смотровая площадка" })).toBeVisible({ timeout: 20000 });
  }
});

test("opens only the selected parking or entrance in a browser without referrer", async ({ page, context }) => {
  await choose(page);
  await context.route("https://2gis.ru/**", route => route.fulfill({ body: "map", contentType: "text/plain" }));
  for (const [i, lat, lon] of [[0, "55.68", "37.33"], [1, "55.67", "37.34"]] as const) {
    const point = page.locator("details").filter({ hasText: "Google Maps" }).nth(i);
    await point.locator("summary").press("Enter");
    const links = point.getByRole("link");
    await expect(links).toHaveCount(3);
    await expect(links.nth(0)).toHaveAttribute("href", `https://yandex.ru/maps/?pt=${lon},${lat}&z=17`);
    await expect(links.nth(1)).toHaveAttribute("href", `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`);
    const popup = page.waitForEvent("popup");
    await links.nth(2).press("Enter");
    const tab = await popup;
    await expect(tab).toHaveURL(`https://2gis.ru/geo/${lon},${lat}`);
    expect(await tab.evaluate(() => document.referrer)).toBe("");
    await tab.close();
  }
});

test("guest selects a trip, sees map, costs and a timed return", async ({ page }) => {
  await choose(page);
  await expect(page.getByRole("heading", { name: "Расходы на одного" })).toBeVisible();
  await expect(page.getByText("Возвращение домой")).toBeVisible();
  await expect(page.getByText("14:00")).toBeVisible();
  await expect(page.getByText("≈ 1216 ₽")).toBeVisible();
  await expect(page.getByText("Уточнить", { exact: true })).toBeVisible();
  if (await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2"))) {
    await expect(page.getByRole("img", { name: "Парковка" })).toBeVisible({ timeout: 20000 });
  } else {
    await expect(page.getByText(/Карта недоступна/)).toBeVisible({ timeout: 20000 });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "← Назад" }).click();
  await expect(page.getByRole("heading", { name: "Куда поедем?" })).toBeFocused();
});

test("Russian dates, Monday-first calendar and 24-hour time work in an English browser", async ({ page }) => {
  await enter(page);
  const date = page.getByLabel("Дата поездки", { exact: true });
  await expect(date).toHaveValue(/^\d{2}\.\d{2}\.\d{4}$/);
  const original = await date.inputValue();
  await page.getByRole("button", { name: "Открыть календарь" }).click();
  const calendar = page.getByRole("dialog");
  await expect(calendar.locator("span").first()).toHaveText("Пн");
  await calendar.getByRole("button", { name: original }).click();
  await date.fill("31.02.2032");
  await page.getByRole("button", { name: "Настроить поездку" }).click();
  await expect(page.getByText(/Введите существующую дату/)).toBeVisible();
  await date.fill(original.replaceAll(".", ""));
  await page.getByLabel("Выезд", { exact: true }).fill("0930");
  await page.getByLabel("Дома до").fill("2105");
  await page.getByRole("button", { name: "Настроить поездку" }).click();
  await expect(page.getByText(`${original} · 09:30–21:05 мск`)).toBeVisible();
  await page.getByRole("button", { name: "← Назад" }).click();
  await expect(date).toHaveValue(original);
  await expect(page.getByLabel("Дома до")).toHaveValue("21:05");
});

test("budget and pace survive editing while quick search resets both limits", async ({ page }) => {
  await enter(page, true);
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Настроить поездку");
  await click("Далее");
  await click("Не важно");
  await expect(page.getByLabel(/Умеренный/)).toBeChecked();
  await page.getByLabel(/Насыщенный/).check();
  await page.getByLabel("Бюджет всей компании").fill("1100");
  await page.getByLabel("В пути туда").fill("40");
  await click("Найти поездки");
  await expect(page.getByRole("heading", { name: /Превышение до 15%/ })).toBeVisible();
  await expect(page.getByText(/Насыщенный темп · остановок: 2/)).toBeVisible();
  await expect(page.getByText("Превышение бюджета: 116 ₽")).toBeVisible();
  await expect(page.getByText("Превышение времени в пути туда: 5 мин")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await click("← Назад");
  await expect(page.getByLabel(/Насыщенный/)).toBeChecked();
  await expect(page.getByLabel("Бюджет всей компании")).toHaveValue("1100");
  await page.getByLabel("Бюджет всей компании").fill("1500");
  await page.getByLabel("В пути туда").fill("45");
  await click("Найти поездки");
  await expect(page.getByRole("heading", { name: "Бюджет нужно уточнить" })).toBeVisible();
  await click("Изменить настройки");
  await click("Найти для одного");
  await expect(page.getByText(/Умеренный темп/)).toBeVisible();
  await expect(page.getByText(/Остаток по учтённым/)).toHaveCount(0);
});

test("empty day can be edited and catalog failure is distinct", async ({ page }) => {
  await enter(page);
  await page.getByRole("button", { name: "Настроить поездку" }).click();
  await page.getByRole("button", { name: "Далее" }).click();
  await page.getByRole("button", { name: "Не важно" }).click();
  const limit = page.getByLabel("В пути туда", { exact: false });
  await limit.fill("25");
  await page.getByRole("button", { name: "Найти поездки" }).click();
  await expect(page.getByText(/Нет подходящих направлений/)).toBeVisible();
  await page.getByRole("button", { name: "← Назад" }).click();
  await expect(limit).toHaveValue("25");
  await page.route("**/api/trip", route => route.fulfill({ status: 503 }));
  await page.getByRole("button", { name: "Найти поездки" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("недоступен");
});

test("family draft survives quick search and invalid ages", async ({ page }) => {
  await enter(page);
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Настроить поездку");
  await page.getByLabel("Взрослые").fill("2");
  const ages = page.getByLabel("Возраст детей");
  await ages.fill("18");
  await click("Далее");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("от 0 до 17");
  await ages.fill("3, 8");
  await click("Далее");
  await page.getByLabel("Природа").check();
  await page.getByLabel("С детьми", { exact: true }).check();
  await click("Далее");
  await click("← Назад");
  await expect(page.getByLabel("Природа")).toBeChecked();
  await click("Не важно");
  await expect(page.getByText("Интересы: любые")).toBeVisible();
  await click("← Назад");
  await expect(page.getByLabel("Природа")).not.toBeChecked();
  await page.getByLabel("Природа").check();
  await page.getByLabel("История и архитектура").check();
  await click("Далее");
  await expect(page.getByLabel("Радиус поиска (км)")).toHaveValue("200");
  await expect(page.getByLabel("В пути туда", { exact: false })).toHaveValue("120");
  const sent = page.waitForRequest(request => request.url().endsWith("/api/trip"));
  await click("Найти поездки");
  expect((await sent).postDataJSON().interests).toEqual(["nature", "history"]);
  await expect(page.getByText("По вашим интересам: Природа")).toBeVisible();
  await click("Выбрать: Учебный парк");
  await expect(page.getByText("Расходы на всех · 4 чел.")).toBeVisible();
  await click("← Назад");
  await click("Изменить настройки");
  await click("Найти для одного");
  await expect(page.getByText("Один взрослый", { exact: true })).toBeVisible();
  await click("← Назад");
  await click("Настроить поездку");
  await expect(ages).toHaveValue("3, 8");
});

test("downloads the program as a local PDF", async ({ page }) => {
  await choose(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Скачать программу в PDF" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^weekend-\d{4}-\d{2}-\d{2}\.pdf$/);
  const bytes = await (await file.createReadStream()).toArray();
  expect(Buffer.concat(bytes).subarray(0, 5).toString()).toBe("%PDF-");
});

test("reads and deletes an offline trip after restarting the browser", async ({ baseURL }, info) => {
  test.skip(info.project.name !== "desktop-chromium", "One persistent Chromium profile");
  const profile = await mkdtemp(join(tmpdir(), "wc-offline-"));
  const launch = (offline: boolean) => chromium.launchPersistentContext(profile, {
    baseURL, offline, serviceWorkers: "allow", viewport: { width: 320, height: 568 },
  });
  let context = await launch(false);
  try {
    const page = await context.newPage();
    await choose(page);
    await page.getByText("Просмотр без сети").click();
    await page.getByRole("button", { name: "Сохранить на устройстве" }).click();
    await expect(page.getByText(/Сохранено:/)).toBeVisible({ timeout: 25000 });
    const stored = await page.evaluate(() => localStorage.getItem("wc:offline-trip:1"));
    expect(stored).not.toMatch(/playwright-only|latitude|longitude|geometry|wc-trip|55\.764|37\.605/);
    expect(await page.evaluate(async () => (await (await caches.open("wc-offline-reader-v1")).keys())
      .map(r => new URL(r.url).pathname))).toEqual(["/trip/offline/view"]);
    await context.close();
    context = await launch(true);
    const reader = await context.newPage();
    await reader.goto("/trip/offline/view");
    await expect(reader.getByText(/Учебный парк/)).toBeVisible();
    await expect(reader.getByText(/Возвращение домой/)).toBeVisible();
    await reader.getByRole("button", { name: "Удалить с устройства" }).click();
    await reader.reload();
    await expect(reader.getByText("Сохранённой поездки нет.")).toBeVisible();
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  }
});

test("shared view in a separate profile cannot plan and stops working after revocation", async ({ page, browser, baseURL }) => {
  const cache = new MemoryCache();
  const guest = await browser.newContext({ baseURL });
  try {
    for (const context of [page.context(), guest]) {
      await context.route("**/api/trip/share", async route => {
        const { id, draft, revoke } = route.request().postDataJSON();
        if (draft) return route.fulfill({ status: 201, json: await publish(cache, draft, "test", "test") });
        if (revoke) return route.fulfill({ json: await revokePublication(cache, id, revoke) });
        const data = await readPublication(cache, id);
        await route.fulfill({ status: data ? 200 : 404, json: data ?? {} });
      });
    }
    await choose(page);
    await page.getByText("Поделиться программой").click();
    await page.getByRole("button", { name: "Создать ссылку на 30 дней" }).click();
    const url = await page.getByLabel(/Ссылка до/).inputValue();
    expect(url).toMatch(/\/shared#[\w-]{43}$/);
    const viewer = await guest.newPage();
    await viewer.goto(url);
    await expect(viewer.getByRole("heading", { name: "Учебный парк" })).toBeVisible();
    await expect(viewer.getByRole("link")).toHaveCount(0);
    await expect(viewer.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    expect((await guest.request.post("/api/trip", { data: {}, headers: { origin: baseURL! } })).status()).toBe(403);
    await page.getByRole("button", { name: "Отозвать ссылку" }).click();
    await expect(page.getByText("Ссылка отозвана.")).toBeVisible();
    await viewer.reload();
    await expect(viewer.getByText(/отозвана или истекла/)).toBeVisible();
  } finally { await guest.close(); }
});

test("pilot analytics requires opt-in and withdrawal leaves the wizard usable", async ({ page }) => {
  const calls: string[] = [];
  await page.route("**/api/trip/metrics", route => {
    const req = route.request();
    const body = req.postDataJSON();
    calls.push(req.method() === "DELETE" ? "delete" : body.stage);
    if (req.method() === "POST") expect(Object.keys(body).sort()).toEqual(["consent", "stage"]);
    return route.fulfill({ status: 204 });
  });
  await choose(page);
  expect(calls).toEqual([]);
  const back = () => page.getByRole("button", { name: "← Назад" }).click();
  await back();
  await back();
  await page.getByText("Добровольная аналитика пилота").click();
  await page.getByLabel("Разрешаю на время этой страницы").check();
  const search = async () => {
    await page.getByRole("button", { name: "Найти для одного" }).click();
    await page.getByRole("button", { name: "Выбрать: Учебный парк" }).click();
  };
  await search();
  await expect.poll(() => calls).toEqual(["started", "completed", "selected"]);
  const revoke = page.getByRole("button", { name: "Отозвать согласие и удалить события" });
  if (!await revoke.isVisible()) await page.getByText("Добровольная аналитика пилота").click();
  await revoke.click();
  await expect(page.getByText("События удалены.")).toBeVisible();
  await back();
  await back();
  await search();
  expect(calls).toEqual(["started", "completed", "selected", "delete"]);
});

test("@a11y guest program works without a map", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null, configurable: true }); });
  await choose(page);
  await expect(page.getByText(/Карта недоступна/)).toBeVisible({ timeout: 20000 });
  const audit = await new AxeBuilder({ page }).analyze();
  expect(audit.violations.filter(v => ["serious", "critical"].includes(v.impact ?? "")).map(v => v.id)).toEqual([]);
});
