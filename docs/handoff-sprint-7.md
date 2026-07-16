# Handoff: Weekend Compass после Спринта 7

Дата: 2026-07-16.

## Текущее состояние

Спринты 1–7 завершены. Recommendation pipeline использует Candidate Generator, Weather Service, прозрачный Ranking Service и дорожные маршруты OSRM. Для routing действуют timeout 6 секунд, два controlled attempts, concurrency limit 3 и bounded TTL-cache 30 минут/500 записей.

`RouteEstimate.source` и публичное `DestinationRecommendation.routingSource` принимают `routing-provider` или `estimate`. При сбое отдельного маршрута поиск продолжается с дорожным расстоянием `direct × 1.22` и формульным ETA; API добавляет warning, UI маркирует значения как оценку. `REQUEST_CANCELLED` не подавляется.

Публичный `router.project-osrm.org` — только demo без SLA. Перед production следует задать собственный или контрактный OSRM-совместимый `ROUTING_API_BASE_URL`.

## Последняя приёмка

```text
npm run lint       PASS
npm run typecheck  PASS
npm run test       PASS — 14 файлов, 62 теста
npm run build      PASS
```

Production routes: `/` static; `/api/geocode`, `/api/health` и `/api/search` dynamic.

## Следующий шаг: Спринт 8 — качественный Attractions Service

1. Выделить `lib/attractions-service.ts` без привязки orchestration к OpenTripMap DTO.
2. Нормализовать категории мест в доменные категории, связанные с `nature`, `city`, `culture`.
3. Устранить дубликаты и пустые/малополезные места; задать детерминированный порядок и лимит.
4. Ввести явный статус данных (`live`, `partial`, `fallback` или эквивалент) на уровне результата направления, а не только отдельных элементов.
5. Не показывать шаблонные fallback-места как проверенные реальные достопримечательности; изменить подписи UI и warning.
6. Ограничить параллельность OpenTripMap для максимум восьми финальных кандидатов, добавить bounded cache и сохранить partial search при сбое одного кандидата.
7. Покрыть тестами нормализацию kinds, релевантность активности, deduplication, пустой ответ, provider error, concurrency/cache и API/UI source status.
8. Обновить `docs/external-apis.md`, риски R-06/R-11, README и создать summary Спринта 8; ADR нужен только при выборе нового провайдера или изменении публичной модели.

Критерий завершения: карточка честно сообщает происхождение достопримечательностей, сбой places provider не ломает остальные рекомендации, нагрузка ограничена, ranking получает нормализованные доменные категории, а все четыре quality gates проходят.

## Ключевые файлы

- `lib/providers.ts` — OSRM и текущий OpenTripMap adapters.
- `lib/routing-service.ts` — реализация Спринта 7 и пример service wrapper.
- `lib/search.ts` — orchestration для восьми финальных кандидатов.
- `lib/types.ts` — `Attraction`, `RouteEstimate`, `DestinationRecommendation`.
- `lib/ranking-service.ts` — правила релевантности attractions.
- `app/page.tsx` — карточка и пользовательские маркировки источников.
- `docs/technical-risks.md` — R-06, R-11 и сниженный R-12.
