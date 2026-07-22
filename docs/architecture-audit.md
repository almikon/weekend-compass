# Архитектурный аудит Weekend Compass

Дата аудита: 2026-07-16. Версия приложения: `0.1.0`.

## Назначение и границы

Weekend Compass — монолитное Next.js-приложение, которое подбирает направления для короткой поездки. Клиент, HTTP-маршруты и серверная бизнес-логика находятся в одном процессе. Спринт 12 добавил PostgreSQL за repository-интерфейсами; очередей и постоянного worker-процесса пока нет.

В Спринте 1 зафиксировано текущее устройство. Алгоритм рейтинга, пользовательское поведение и набор внешних API не изменялись.

## Текущий поток данных

```text
app/page.tsx
  ├─ GET /api/geocode?q=...
  │    └─ Open-Meteo Geocoding
  │
  └─ POST /api/search
       ├─ Zod: проверка тела запроса
       └─ lib/search.ts: оркестрация
            ├─ lib/providers.ts: Overpass API
            │    └─ lib/fallback.ts при ошибке
            ├─ lib/providers.ts: Open-Meteo Forecast (до 28 кандидатов)
            ├─ lib/weather.ts: weather score
            ├─ lib/geo.ts: travel score и оценка времени
            ├─ lib/providers.ts: OpenTripMap или fallback-достопримечательности
            └─ lib/search.ts: общий рейтинг и SearchResponse
                 └─ app/page.tsx: карточки и ссылки на OpenStreetMap
```

## Состав модулей

| Область | Файлы | Ответственность | Наблюдение |
| --- | --- | --- | --- |
| UI | `app/page.tsx`, `app/globals.css` | Форма, геолокация, вызовы API, результаты | Состояние и разметка сосредоточены в одном компоненте |
| HTTP API | `app/api/geocode/route.ts`, `app/api/search/route.ts` | Входные данные и HTTP-ответы | Схема search локальна маршруту; единая модель ошибок отсутствует |
| Оркестрация | `lib/search.ts` | Полный сценарий поиска и общий рейтинг | Зависит от конкретных функций провайдеров, внедрения зависимостей нет |
| Провайдеры | `lib/providers.ts` | HTTP, DTO, адаптация четырёх интеграций | Сетевой транспорт и адаптеры смешаны в одном файле |
| Доменная логика | `lib/weather.ts`, `lib/geo.ts` | Погодный скоринг и географические вычисления | Чистые функции, пригодные для unit-тестов |
| Модели | `lib/types.ts` | Внутренние типы запроса и ответа | DTO провайдеров частично описаны локально и частично через `Record` |
| Fallback | `lib/fallback.ts` | Резервные кандидаты и места | Кандидаты пригодны только для Москвы и Лондона |

## Поведение при ошибках

- Ошибка Overpass полностью заменяет результат встроенным списком.
- Ошибки отдельных погодных запросов изолируются через `Promise.allSettled`; успешные прогнозы сохраняются.
- Ошибка OpenTripMap скрывается и заменяется шаблонными достопримечательностями.
- Некорректный `POST /api/search` возвращает `400`; остальные ошибки поиска — `500`.
- Ошибка геокодирования возвращает `502`.
- Причина, провайдер и идентификатор запроса наружу не передаются; структурированного серверного логирования нет.

## Положительные свойства

- Включены строгий TypeScript и `noEmit`.
- Вход `POST /api/search` проверяется Zod.
- Погодный скоринг и географические вычисления отделены в чистые функции.
- Частичный отказ погодных запросов не уничтожает успешные результаты.
- Секрет OpenTripMap читается только на сервере; в клиентский код не передаётся.
- В репозитории не обнаружены сохранённые секреты.

## Границы после Спринта 2

- `lib/types.ts` содержит доменные модели и compatibility aliases текущего API.
- `lib/provider-ports.ts` определяет интерфейсы внешних зависимостей.
- `lib/providers.ts` содержит конкретные HTTP-реализации и нормализующие адаптеры; их физическое разделение отложено до постепенной миграции.
- `lib/search-schema.ts` содержит схему и доменные проверки запроса.
- `lib/errors.ts` содержит типизированные validation/provider errors.
- `lib/search.ts` является recommendation use case и принимает `RecommendationProviders`.

## Целевая структура модулей

Переход выполняется постепенно в следующих спринтах, без массового переноса файлов:

```text
src/
  app/
  modules/
    location/
    candidates/
    weather/
    places/
    routing/
    ranking/
    recommendations/
  shared/
    config/
    errors/
    http/
    types/
```

Правило зависимости: HTTP-маршруты вызывают сценарии приложения; сценарии зависят от интерфейсов провайдеров и доменных моделей; конкретные внешние DTO остаются внутри адаптеров.

## Решения, отложенные за пределы Спринта 2

- Не менять формулу рейтинга до выделения и тестирования ranking-модуля.
- Не добавлять БД, Redis и авторизацию до стабилизации основного поиска.
- Не подключать routing API до выделения внутренних моделей и интерфейса `RoutingProvider`.
- Не заменять fallback до появления отдельного Candidate Generator.

Полный реестр рисков находится в `docs/technical-risks.md`, интеграций — в `docs/external-apis.md`.

## Граница кэширования после Спринта 15

Provider services сначала читают bounded process-local L1, затем общий `CachePort` L2. Redis adapter и ключи находятся в `lib/cache/`; ranking/domain modules не импортируют Redis API. На L2 miss используется lease lock, а недоступный Redis прозрачно превращается в miss с circuit breaker. Детали TTL и инвалидации: [`caching.md`](caching.md).

## Граница хранения после Спринта 12

```text
POST /api/search ──> recommendation use case ──> HTTP response
        │                         └── after() ──> SearchRepository
        └── safeTrack() ──> AnalyticsSink ──> AnalyticsEventRepository
                                                │
                                          Drizzle + pg pool
                                                │
                                           PostgreSQL
```

HTTP route и ranking-код не импортируют ORM. `lib/storage/contracts.ts` задаёт
порты, `lib/storage/repositories.ts` содержит Drizzle-адаптеры, а миграции в
`drizzle/` полностью создают схему. Ошибки вторичной записи безопасно логируются;
точные координаты, текст старта и даты поездки через границу хранения не проходят.
## Граница безопасности после Спринта 16

HTTP routes вызывают единый rate-limit boundary до дорогой бизнес-логики. Redis Lua обеспечивает атомарное окно между replicas; изолированный memory store является только аварийной защитой с пониженными лимитами. Bounded body reader и Zod validation остаются transport boundary и не проникают в ranking domain.
# Поставка (Спринт 18)

Production artifact — immutable OCI image из standalone Next.js output. GitHub Actions строит его один раз, staging и production получают один digest; data plane (PostgreSQL/Redis) и OAuth origins разделены GitHub Environments.
