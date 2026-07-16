# Спринт 8: качественный Attractions Service

Статус: завершён 2026-07-16.

## Реализовано

- Добавлен `lib/attractions-service.ts`, не зависящий от OpenTripMap DTO.
- OpenTripMap `kinds` нормализуются в `nature`, `city`, `culture`; ranking работает только с доменными категориями.
- Пустые, низкоценные и повторяющиеся места удаляются; порядок детерминирован и учитывает выбранную активность, лимит — пять мест.
- Результат направления содержит `attractionsStatus: live | partial | fallback`.
- Fallback отображается как общие «Идеи», а не как проверенные реальные достопримечательности; API добавляет warning.
- Fallback-идеи не учитываются в attraction/preference score и не завышают рейтинг направления.
- Максимум восемь финальных направлений обрабатываются с concurrency limit 3, in-flight dedup и bounded TTL-cache 30 минут/500 записей; fallback-cache — 5 минут.
- Ошибка одного places-вызова не отменяет рекомендации, `REQUEST_CANCELLED` распространяется вверх.
- Добавлен [ADR 0004](adr/0004-attractions-domain-status.md), обновлены README, реестр API и риски R-06/R-11.

## Тесты

Покрыты нормализация kinds, релевантность активности, фильтрация, deduplication, deterministic order/limit, пустой ответ, provider error, cancellation, concurrency, in-flight dedup, bounded TTL-cache, публичный source status/warning и UI-подписи.

## Приёмка

```text
npm run lint       PASS
npm run typecheck  PASS
npm run test       PASS — 16 файлов, 69 тестов
npm run build      PASS
```

Production routes: `/` static; `/api/geocode`, `/api/health` и `/api/search` dynamic.
