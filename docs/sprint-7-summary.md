# Спринт 7: дорожные маршруты с контролируемым fallback

Статус: завершён 2026-07-16.

## Реализовано

- Добавлен OSRM Route API adapter с runtime-валидацией DTO и преобразованием метров/секунд в км/минуты.
- Координаты отправляются в требуемом OSRM порядке `longitude,latitude`.
- Создан `lib/routing-service.ts`: concurrency limit 3, TTL-cache 30 минут, максимум 500 записей.
- Реальный маршрут запрашивается только для максимум восьми кандидатов, прошедших предварительный отбор.
- При timeout, недоступности, `NoRoute` и невалидных данных используется детерминированная fallback-оценка дорожного расстояния и ETA.
- Отмена пользовательского запроса распространяется вверх и не маскируется fallback-результатом.
- Итоговый travel score считается по реальному маршруту либо явно отмеченной оценке.
- API расширен полем `routingSource`; при fallback добавляется warning.
- UI различает реальные дорожные значения и оценку.
- Добавлена конфигурация `ROUTING_API_BASE_URL`; health endpoint сообщает `demo` или `custom`, не раскрывая URL.
- Обновлены реестр API, технический риск R-12, README и [ADR 0003](adr/0003-osrm-routing-fallback.md).

## Тесты

Покрыты нормализация OSRM, malformed/NoRoute, порядок координат, округление, fallback, cancellation, cache, concurrency limit, конфигурация endpoint и интеграция источника маршрута в search API.

## Приёмка

```text
npm run lint       PASS
npm run typecheck  PASS
npm run test       PASS — 14 файлов, 62 теста
npm run build      PASS
```

Production routes: `/` static; `/api/geocode`, `/api/health` и `/api/search` dynamic.
