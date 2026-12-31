# Weekend Compass

Weekend Compass помогает выбрать направление на выходные и спланировать поездку на день.

**Этап 2 — персонализация.** [Мастер `/trip`](https://87.199.202.140/trip) доступен по приглашению без регистрации. Быстрый поиск рассчитан на одного взрослого. В подробном поиске можно указать компанию, интересы и ограничения. В программе — поездка из Москвы, одно или несколько мест с общей парковкой, обед и возвращение.

[Дорожная карта и задачи](docs/roadmap.md) · [Состояние проекта](docs/current-state.md) · [Как проверить мастер](docs/pilot-plan.md) · [Целевой сценарий](docs/product-vision.md) · [Риски до пилота](docs/technical-debt.md) · [Словарь](CONTEXT.md) · [Работа с репозиторием](AGENTS.md)

## Что умеет поиск на главной странице `/`

- Ищет исходный город через Open-Meteo Geocoding или использует геолокацию браузера.
- Находит города в радиусе 50–350 км через OpenStreetMap Overpass.
- Загружает прогноз Open-Meteo на выбранные даты.
- Считает собственный рейтинг по погоде, расстоянию и достопримечательностям.
- Загружает реальные места из OpenStreetMap/Overpass без ключа, при наличии ключа предпочитает OpenTripMap, нормализует источники в категории `nature`, `city`, `culture` и честно показывает качество данных.
- По запросу пользователя лениво загружает интерактивную карту, синхронизирует её маркеры с карточками и показывает только реальную геометрию маршрута OSRM.
- При сбое Overpass использует отмеченную резервную подборку для нескольких регионов из `lib/fallback.ts`.

## Требования

- Node.js от 22.12.0. В CI и Docker используется 22.24.0.
- npm, поставляемый с Node.js.
- Необязательно: API key OpenTripMap. Без него реальные места загружаются из OpenStreetMap/Overpass.
- Необязательно: Redis 7 для общего L2-кэша между экземплярами.

## Локальный запуск

```bash
npm ci
```

Скопируйте пример окружения:

```bash
cp .env.example .env.local
```

В PowerShell вместо `cp` можно использовать:

```powershell
Copy-Item .env.example .env.local
```

Запустите приложение:

```bash
npm run dev
```

Откройте http://localhost:3000.

Если PowerShell запрещает запуск `npm.ps1`, используйте `npm.cmd`, например `npm.cmd run dev`. Менять системную Execution Policy для проекта не требуется.

## Переменные окружения

| Имя | Обязательность | Назначение |
| --- | --- | --- |
| `OPENTRIPMAP_API_KEY` | Необязательно | Доступ к OpenTripMap как предпочтительному источнику мест. Без ключа используются реальные места OpenStreetMap/Overpass; общие идеи остаются последним резервом |
| `APP_USER_AGENT` | Необязательно | Идентификатор приложения и контактный URL для внешних API. По умолчанию используется URL репозитория |
| `ROUTING_API_BASE_URL` | Необязательно | OSRM-совместимый routing endpoint. Публичный default не имеет SLA; для production нужен собственный или контрактный endpoint |
| `REDIS_URL` | Необязательно | Redis L2 cache; без него поиск работает на bounded process-local L1 |
| `REDIS_CONNECT_TIMEOUT_MS` | Необязательно | Timeout первого соединения Redis, по умолчанию 500 мс |
| `REDIS_TEST_URL` | Для Redis integration-теста | Отдельная Redis DB/instance; production cache тестами не очищается |
| `NEXT_PUBLIC_MAP_STYLE_URL` | Необязательно | Публичный URL MapLibre-стиля. По умолчанию OpenFreeMap Liberty; значение попадает в browser bundle и не должно быть секретом |
| `CANDIDATE_LIMIT` | Необязательно | Максимум кандидатов до загрузки погоды, по умолчанию 28 |
| `CANDIDATE_MIN_POPULATION` | Необязательно | Минимальное население для live towns, по умолчанию 5 000 |
| `CANDIDATE_GEOGRAPHIC_SECTORS` | Необязательно | Число секторов равномерного географического отбора, по умолчанию 8 |
| `DATABASE_URL` | Для постоянного хранения | PostgreSQL connection URL; только server-side secret |
| `DATABASE_TEST_URL` | Для integration-тестов | URL отдельной БД с именем, заканчивающимся на `_test` |
| `DATABASE_POOL_MAX` | Необязательно | Максимум соединений process-local pool, по умолчанию 10 |
| `DATABASE_SSL` | Необязательно | Включить проверяемый TLS для PostgreSQL |
| `DATA_RETENTION_DAYS` | Необязательно | Retention поисков и событий, по умолчанию 90 дней |
| `DATA_RETENTION_BATCH_SIZE` | Необязательно | Размер порции cleanup, по умолчанию 500 |
| `BETTER_AUTH_SECRET` | Для аккаунтов | Серверный ключ подписи auth cookie, минимум 32 случайных байта |
| `BETTER_AUTH_URL` | Для аккаунтов | Канонический origin приложения и OAuth callback base URL |
| `NEXT_PUBLIC_APP_URL` | Для аккаунтов | Публичный origin в trusted-origin allowlist |
| `GOOGLE_CLIENT_ID` | Для входа через Google | Client ID Google OAuth Web Application |
| `GOOGLE_CLIENT_SECRET` | Для входа через Google | Client secret Google OAuth; только server-side secret |

Секрет хранится только в `.env.local`. Файл игнорируется Git и не должен попадать в логи или клиентский bundle.

## Проверки качества

```bash
npm run lint
npm run typecheck
npm run test
npm run test:integration
npm run test:e2e
npm run test:a11y
npm run build
```

Для разработки тестов доступен watch-режим:

```bash
npm run test:watch
```

## Архитектура

- `app/page.tsx` — оркестрация состояния основного клиентского сценария и отмена устаревших запросов.
- `app/components/` — небольшие компоненты формы, combobox, настроек, состояний, панели выдачи, списка и карточки.
- `app/components/MapComparison.tsx`, `DestinationMap.tsx` — opt-in загрузка тяжёлого MapLibre chunk, состояния деградации и lifecycle интерактивной карты.
- `app/api/geocode` — HTTP-прокси геокодирования.
- `app/api/search` — валидация и запуск сценария поиска.
- `app/api/health` — безопасная проверка конфигурации провайдеров.
- `lib/search-schema.ts` — схема и доменная проверка входа поиска.
- `lib/provider-ports.ts` — интерфейсы внешних зависимостей.
- `lib/providers.ts` — проверяемые адаптеры и текущие HTTP-реализации.
- `lib/errors.ts` — типизированные ошибки приложения и провайдеров.
- `lib/http.ts` — общий HTTP-клиент, timeout, cancellation, retry и response limits.
- `lib/candidate-generator.ts` — фильтрация, дедупликация и географический отбор направлений.
- `lib/weather-service.ts` — нормализованный прогноз, доступность дат, concurrency limit и cache.
- `lib/ranking-service.ts`, `lib/ranking-config.ts` — чистый рейтинг и проверяемые веса формулы v1.
- `lib/recommendation-explanation.ts` — текстовые причины и компромисс, отделённые от числового расчёта.
- `lib/routing-service.ts` — ограничение параллельности, TTL-cache и контролируемая fallback-оценка маршрута.
- `lib/attractions-service.ts` — нормализация категорий, отсев общих названий и мемориальных табличек, quality-score по Wikidata/Wikipedia/heritage, deduplication, лимит, concurrency и bounded cache мест.
- `lib/attractions-presentation.ts` — единые честные UI-подписи для `live`, `partial` и `fallback`.
- `lib/location-search.ts` — debounce, отмена и защита от устаревших ответов поиска города.
- `lib/combobox-controller.ts` — чистая логика клавиатурной навигации по подсказкам.
- `lib/search-ui.ts` — клиентская валидация, классификация состояний, детерминированная сортировка и фильтры; серверный ranking не дублируется.
- `lib/map-comparison.ts` — лимит маркеров, bounds, выбор по стабильному id, безопасная ссылка маршрута и деградация optional map chunk.
- `lib/request-context.ts`, `lib/logger.ts` — request ID и безопасные структурированные логи.
- `lib/cache/` — общий cache port, Redis/noop adapters, versioned keys, runtime validation, lock и метрики.
- `lib/weather.ts` — погодный скоринг.
- `lib/geo.ts` — геометрическое расстояние и fallback-оценка дорожного расстояния/времени.
- `lib/search.ts` — оркестрация и итоговый рейтинг.

Документация Спринта 1:

- [Архитектурный аудит](docs/architecture-audit.md)
- [Реестр внешних API](docs/external-apis.md)
- [Технические риски](docs/technical-risks.md)
- [ADR-шаблон](docs/adr/README.md)
- [ADR 0001: границы провайдеров](docs/adr/0001-provider-boundaries.md)
- [Backlog Спринта 2](docs/sprint-2-backlog.md)
- [Итоги Спринта 3](docs/sprint-3-summary.md)
- [Итоги Спринта 4](docs/sprint-4-summary.md)
- [Итоги Спринта 5](docs/sprint-5-summary.md)
- [Итоги Спринта 6](docs/sprint-6-summary.md)
- [Итоги Спринта 7](docs/sprint-7-summary.md)
- [Итоги Спринта 8](docs/sprint-8-summary.md)
- [Итоги Спринта 9](docs/sprint-9-summary.md)
- Спринт 10: отдельный отчёт отсутствует.
- [Итоги Спринта 11](docs/sprint-11-summary.md)
- [Итоги Спринта 12](docs/sprint-12-summary.md)
- [Итоги Спринта 13](docs/sprint-13-summary.md)
- [Итоги Спринта 14](docs/sprint-14-summary.md)
- [Итоги Спринта 15](docs/sprint-15-summary.md)
- [Итоги Спринта 16](docs/sprint-16-summary.md)
- [Итоги Спринта 17](docs/sprint-17-summary.md)
- [Итоги Спринта 18](docs/sprint-18-summary.md)
- [Итоги Спринта 19](docs/sprint-19-summary.md)
- [Итоги Спринта 20](docs/sprint-20-summary.md)
- [Итоги Спринта 21](docs/sprint-21-summary.md)
- [Стратегия тестирования](docs/testing.md)
- [Окружения и поставка](docs/environments.md)
- [Deployment runbook](docs/deployment.md)
- [Rollback runbook](docs/rollback.md)
- [Observability](docs/observability.md)
- [Производительность и SLO](docs/performance.md)
- [Privacy data inventory](docs/privacy-data-inventory.md)
- [Production checklist](docs/production-checklist.md)
- [Безопасность API](docs/security.md)
- [Security checklist](docs/security-checklist.md)
- [Кэширование и стоимость API](docs/caching.md)
- [Авторизация и пользовательские данные](docs/authentication.md)
- Аккаунт: [авторизация](docs/authentication.md), [passkeys и 2FA](docs/passkeys-2fa.md), [эксплуатация](docs/account-operations.md).
- [ADR 0002: прозрачный рейтинг v1](docs/adr/0002-transparent-ranking-v1.md)
- [ADR 0003: OSRM и контролируемый fallback](docs/adr/0003-osrm-routing-fallback.md)
- [ADR 0004: доменная модель и происхождение мест](docs/adr/0004-attractions-domain-status.md)
- [ADR 0005: состояния клиентского поиска](docs/adr/0005-client-search-state.md)
- MapLibre и OpenFreeMap: [внешние сервисы](docs/external-apis.md).
- [ADR 0007: Drizzle и PostgreSQL](docs/adr/0007-drizzle-postgresql.md)
- [ADR 0008: Better Auth и серверные сессии](docs/adr/0008-better-auth-database-sessions.md)
- [PostgreSQL: схема и эксплуатация](docs/database.md)
- [Handoff после Спринта 7](docs/handoff-sprint-7.md)
- [Handoff после Спринтов 1–5](docs/handoff-sprints-1-5.md)

## Product analytics

Sprint 11 adds privacy-minimized funnel analytics. Each search receives a random
`searchId`, distinct from diagnostic `requestId`, and browser actions retain that
ID through route opening and feedback. Events are disabled in preview/local
environments unless explicitly enabled with `ANALYTICS_ENABLED=true`.

With `DATABASE_URL`, analytics and privacy-minimized search history are stored in
PostgreSQL. Without it, analytics falls back to the bounded process-local buffer
(5,000 events, rolling 24 hours). Inspect the reproducible aggregate with `GET /api/analytics/summary`. See
[`docs/analytics-events.md`](docs/analytics-events.md) and
[`docs/sprint-11-summary.md`](docs/sprint-11-summary.md).

## PostgreSQL для локальной разработки

```bash
docker compose up -d postgres redis
npm run db:migrate
npm run test:integration
```

Compose создаёт постоянную локальную БД `weekend_compass` и отдельную
`weekend_compass_test`; healthcheck ждёт `pg_isready`. Миграции находятся в
`drizzle/`. Проверка очистки без удаления: `npm run db:cleanup -- --dry-run`;
одна порция удаления: `npm run db:cleanup`. Подробности, восстановление и
troubleshooting: [`docs/database.md`](docs/database.md).

## Внешние сервисы

Приложение обращается к Open-Meteo Geocoding, Open-Meteo Forecast, публичным Overpass и OSRM API, OpenFreeMap после явного открытия карты и, при наличии ключа, OpenTripMap. Free Open-Meteo предназначен для некоммерческого использования и требует attribution. Публичные OpenFreeMap, Overpass и OSRM не имеют SLA. Актуальные endpoints, лимиты и лицензии зафиксированы в `docs/external-apis.md`.

## Ограничения MVP

- Публичный OSRM endpoint предназначен для demo и не подходит как production-зависимость; при его сбое применяется явно отмеченная оценка.
- Публичный OpenFreeMap не имеет SLA и может быть прекращён; URL стиля настраивается, а список остаётся полноценным без карты.
- Публичный Overpass может отвечать нестабильно. Запросы ограничены коротким timeout без повторного POST, общий circuit breaker не размножает запросы во время сбоя, а Redis хранит успешные города и места как stale-if-error резерв.
- Fallback-каталог разрежен для удалённых регионов.
- Без OpenTripMap приложение запрашивает реальные места из OpenStreetMap/Overpass. Общие идеи с явной маркировкой используются только при недоступности обоих источников и не выдаются за проверенные достопримечательности.
- Production providers, operator contacts, legal review, коммерческие API-тарифы и успешный restore drill ещё не подтверждены; это блокеры публичной beta.
- Перед коммерческим запуском необходимо выбрать подходящие тарифы и повторно проверить условия провайдеров.

## Текущий этап

Спринты 1–21 реализованы. Основной сценарий декомпозирован, управляется с клавиатуры и показывает `initial`, `loading`, `success`, `partial`, `empty`, `error` и `fallback`. PostgreSQL хранит поиски, результаты и события через repository-интерфейсы; Redis координирует cache/rate limits. Вход через Google или email/password добавляет серверные сессии, профиль, избранное и историю. CI/CD, observability, нагрузочные safeguards, consent и legal/operations runbooks готовы репозиторно; организационные go-live блокеры перечислены в production checklist.

UI проверен на ширинах 320, 480, 768 px и desktop. Тесты критического сценария проверяют ARIA-разметку и live-регионы без отдельного DOM-фреймворка; чистые контроллеры combobox и выдачи тестируются напрямую в Vitest.
