# Handoff: Weekend Compass после Спринтов 1–5

Дата: 2026-07-16.

## Состояние репозитория

- Путь: `C:\Users\Admin\weekend-compass`.
- Ветка: `main`.
- Последний commit: `c00c137 Initial commit`.
- Все изменения Спринтов 1–5 находятся в рабочем дереве и **не закоммичены**.
- Не выполнять reset/checkout: рабочее дерево содержит всю реализованную работу.
- Бизнес-сценарий работает как Next.js-монолит с App Router.

## Выполненные спринты

### Спринт 1 — аудит и контроль качества

- Исправлен невоспроизводимый `package-lock.json`: внутренний registry заменён на `registry.npmjs.org`.
- Настроены ESLint, TypeScript check, Vitest, production build.
- Добавлены архитектурный аудит, реестр внешних API, риски и ADR-шаблон.
- README соответствует фактическому проекту.

### Спринт 2 — доменные модели и границы

- Доменные модели находятся в `lib/types.ts`.
- Provider ports находятся в `lib/provider-ports.ts`.
- Внешние DTO проходят Zod runtime-validation и нормализацию.
- Search schema вынесена в `lib/search-schema.ts`; проверяются прошлые, повторяющиеся, обратные и слишком далёкие даты.
- `searchDestinations` принимает зависимости и тестируется без сети.
- Принят `docs/adr/0001-provider-boundaries.md`.

### Спринт 3 — надёжные внешние API

- `lib/http.ts`: timeout, caller cancellation, controlled retry, status mapping, JSON parsing и лимит ответа 1 MB.
- GET/HEAD retry разрешён только для transient-ошибок; Overpass POST включён явно.
- `lib/errors.ts`: типизированные validation/provider/availability errors.
- `lib/request-context.ts` и `lib/logger.ts`: request ID, JSON logs и redaction секретов.
- API возвращает `x-request-id`; ошибки содержат request ID.
- Добавлен `GET /api/health`, который не раскрывает ключи.
- User-Agent содержит URL реального GitHub-репозитория.

### Спринт 4 — Candidate Generator

- `lib/candidate-generator.ts` — чистый генератор без сети.
- Реализованы пересчёт расстояния, минимальная дистанция, радиус, значимость, исключение administrative/village, дедупликация и лимит.
- Результаты распределяются round-robin по географическим секторам.
- Диагностика отбора записывается в структурированные логи.
- Fallback всегда маркируется `source: fallback`.
- Каталог fallback расширен за пределы Москвы и Лондона: несколько регионов России, Европы, США и Японии.

### Спринт 5 — Weather Service

- `lib/weather-service.ts`: concurrency limit 5 и in-memory TTL cache 5 минут/500 записей.
- `NormalizedForecast` содержит IANA timezone, UTC offset, status, daily/hourly данные и `unavailableDates`.
- Нормализуются temperature, precipitation, probability, wind, cloud cover и weather code.
- Hourly timestamps сохраняются как локальное время направления (`timezone=auto`).
- Пропуски сохраняются как `null`, не превращаются в нули.
- Статусы: `available`, `partial`, `unavailable`.
- Полностью невозможный диапазон даёт `ForecastUnavailableError`.
- UI показывает `—`, `нет данных` и `❔` для отсутствующего прогноза.

## Последняя проверка

Успешно выполнено после завершения Спринта 5:

```text
npm run lint       PASS
npm run typecheck  PASS
npm run test       PASS — 11 files, 45 tests
npm run build      PASS
```

Production routes:

```text
/                 static
/api/geocode      dynamic
/api/health       dynamic
/api/search       dynamic
```

## Ключевые файлы

- `README.md` — запуск, окружение, архитектура и текущий этап.
- `lib/search.ts` — recommendation use case и текущая итоговая формула.
- `lib/weather.ts` — текущий weather scoring; основной объект рефакторинга Спринта 6.
- `lib/providers.ts` — адаптеры и concrete provider implementations.
- `lib/http.ts` — общий HTTP-клиент.
- `lib/candidate-generator.ts` — чистый Candidate Generator.
- `lib/weather-service.ts` — cache/concurrency/availability.
- `docs/technical-risks.md` — актуальный реестр рисков.
- `docs/sprint-3-summary.md`, `sprint-4-summary.md`, `sprint-5-summary.md` — приёмка последних этапов.

## Известные ограничения

- Изменения ещё не разбиты на commits.
- Fallback-каталог стал шире, но остаётся разреженным для удалённых регионов.
- OpenTripMap необязателен; без ключа возвращаются явно маркированные шаблонные места.
- Routing пока математический, без дорожного API — это Спринт 7.
- Weather score уже умеет partial data, но формула ещё не выделена в прозрачный Ranking Service.
- Внешние вызовы логируют success/failure на каждый запрос; уровень/объём логирования можно пересмотреть перед production.
- БД, Redis, аккаунты, rate limiting и CI/CD намеренно ещё не добавлялись.

## Следующий шаг: Спринт 6

Необходимо остановиться на текущей точке и продолжать именно со Спринта 6 — «Прозрачный Ranking Service»:

1. Выделить чистые `calculateWeatherScore`, `calculateTravelScore`, `calculateAttractionsScore`, `calculatePreferenceScore`, `calculateDestinationScore`.
2. Перенести веса в конфигурацию и проверить, что сумма равна `1`.
3. Ограничить каждый компонент диапазоном `0–100`.
4. Формализовать temperature/rain/duration/wind/cloud/activity rules.
5. Сохранить и расширить API `scoreBreakdown`.
6. Разделить числовой расчёт и генерацию текста.
7. Добавить эталонные и граничные сценарии.
8. Создать ADR первой версии рейтинга.
9. В UI показать минимум две причины рекомендации и один недостаток.

Критерий завершения Спринта 6: детерминированный рейтинг без сети, отдельные тесты каждого компонента, корректные веса, breakdown в API и объяснение в UI.
