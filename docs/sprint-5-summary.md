# Спринт 5: нормализованный прогноз погоды

Статус: завершён 2026-07-16.

## Реализовано

- Weather Service в `lib/weather-service.ts`, отделённый от Open-Meteo adapter и ranking.
- Единый `NormalizedForecast` содержит timezone, UTC offset, статус, daily/hourly данные и недоступные даты.
- Daily: minimum/maximum temperature, precipitation, precipitation probability, wind, cloud cover и weather code.
- Hourly: локальное время направления, temperature, precipitation, probability, wind, cloud cover и weather code.
- Запрос Open-Meteo использует `timezone=auto`; исходные локальные timestamps хранятся как `localTime` вместе с IANA timezone.
- Все отсутствующие числовые значения сохраняются как `null`, а не превращаются в нули.
- Статусы: `available`, `partial`, `unavailable`.
- Полностью недоступный выбранный диапазон преобразуется в понятный `ForecastUnavailableError`.
- Частично доступный диапазон сохраняет успешные дни и перечисляет `unavailableDates`.
- Semaphore ограничивает число одновременных запросов до пяти.
- In-memory cache на пять минут дедуплицирует одновременные запросы и ограничен 500 записями.
- Ошибочные promises удаляются из cache и могут быть повторены следующим запросом.
- Погодный адаптер и сервис не импортируют и не рассчитывают продуктовый рейтинг.

## Поведение ranking и UI

- Ranking получает только нормализованную модель.
- При частичных данных score вычисляется по доступным компонентам с нормализацией их весов.
- Если у отдельного кандидата весь прогноз недоступен, `Promise.allSettled` сохраняет остальные направления.
- UI показывает `—`, `нет данных` и `❔` вместо ложных нулей.

## Проверка

Тесты покрывают полный ответ, локальные hourly timestamps, несогласованные массивы, частичные null-значения, недоступную дату, cache hit/expiry и ограничение параллельности.
