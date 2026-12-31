import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

test("offline design: quick trip and family, validation, no matches and editing", async ({ page }) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true }).click();
  const width = async () => expect(await page.evaluate(() =>
    document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const requests: string[] = [];
  page.on("request", request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
  await page.goto(pathToFileURL(resolve("docs/wizard-preview.html")).href);
  await width();
  await page.getByLabel("Дата поездки").fill("31.02.2027");
  await button("Найти для одного");
  await expect(page.getByRole("alert")).toContainText("Введите дату");
  await page.getByLabel("Дата поездки").fill("03012027");
  await button("Найти для одного");
  const summary = page.locator("#summary");
  await expect(summary).toContainText("03.01.2027 · 09:00–20:00 мск");
  await button("← Назад");
  await button("Настроить поездку");
  await page.getByLabel("Взрослые").fill("2");
  const ages = page.getByLabel("Возраст детей");
  await ages.fill("18");
  await button("Далее");
  await expect(ages).toBeFocused();
  await ages.fill("3, 8");
  await page.getByLabel("С питомцем").check();
  await width();
  await button("Далее");
  await page.getByLabel("Природа").check();
  await page.getByLabel("Красивые места").check();
  await width();
  await button("Далее");
  await page.getByLabel("Бюджет на всех").fill("5000");
  await page.getByLabel("Темп").selectOption({ label: "Спокойный" });
  await width();
  await button("Найти поездки");
  for (const text of ["3, 8", "с питомцем", "Природа, Красивые места", "5000 ₽", "Спокойный"]) {
    await expect(summary).toContainText(text);
  }
  await button("Показать пустой результат");
  await expect(page.getByRole("heading")).toHaveText("Нет подходящих поездок");
  await width();
  await button("Изменить настройки");
  await button("Найти для одного");
  await expect(summary).not.toContainText("с питомцем");
  await button("← Назад");
  await button("Настроить поездку");
  await expect(ages).toHaveValue("3, 8");
  expect(requests).toEqual([]);
});
