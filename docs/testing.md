# Стратегия тестирования

Пирамида разделена на быстрые unit-тесты Vitest, opt-in integration-тесты реальных PostgreSQL/Redis и изолированные browser-тесты Playwright. E2E перехватывают все прикладные HTTP-вызовы и используют `tests/fixtures/providers-v1.ts`; production API, tiles и OAuth в автоматическом наборе не вызываются.

## Команды

- `npm run test:unit` — чистые модули, adapters и route contracts без внешней инфраструктуры.
- `npm run test:integration` — реальные временные test databases из `DATABASE_TEST_URL` и `REDIS_TEST_URL`; тесты безопасно skip, когда URLs не заданы.
- `npm run test:e2e` — desktop и два mobile viewport, без a11y-tagged тестов.
- `npm run test:a11y` — axe; serious/critical violations завершают набор ошибкой.
- `npm run test:all` — полный pipeline.

Перед первым E2E выполните `npx playwright install chromium`. Fixtures версионируются суффиксом `V1`, содержат только синтетические данные и обязаны иметь success, empty, partial, malformed, timeout, rate-limit и unavailable варианты. Новая несовместимая форма получает новую версию; старую не переписывают без миграции тестов.

Flaky-тесты не лечатся sleeps: ожидание выполняется по доступному имени/role или сетевому ответу. CI допускает один retry только с trace. Для ручного smoke проверьте Tab/Shift+Tab от города до submit, объявление результатов screen reader и выбор маркера реальной WebGL-карты.

Troubleshooting: занятый порт 3100 освобождают до запуска; отсутствующий Chromium устанавливают командой выше; integration URLs должны указывать только на отдельные test instances.
