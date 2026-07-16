# Реестр внешних API

Проверено 2026-07-17. Ограничения и тарифы могут меняться; перед публичным или коммерческим запуском их нужно проверить повторно.

| Провайдер | Назначение и endpoint | Авторизация | Текущее использование | Ограничения и обязательства |
| --- | --- | --- | --- | --- |
| Open-Meteo Geocoding | `https://geocoding-api.open-meteo.com/v1/search` | Без ключа для open-access; коммерческий endpoint использует API key | До 8 результатов, русский язык; UI debounce 300 мс и отменяет предыдущий запрос | Free API — только некоммерческое использование. Данные требуют attribution по CC BY 4.0. Общие free-лимиты Open-Meteo: 600/мин, 5 000/час, 10 000/день, 300 000/месяц |
| Open-Meteo Forecast | `https://api.open-meteo.com/v1/forecast` | То же | Отдельный запрос для каждого из максимум 28 кандидатов; 16 дней прогноза, daily-поля, `timezone=auto` | Нет гарантии доступности free-tier. Даты вне доступного прогноза дают пустой нормализованный результат. Для коммерческого использования нужен подходящий платный план/endpoint |
| OpenStreetMap Overpass | `https://overpass-api.de/api/interpreter` | Нет | POST-запрос городов/посёлков в радиусе; timeout в запросе 18 с, клиентский timeout 20 с | Публичная community-инфраструктура без SLA. Оператор указывает безопасный ориентир менее 10 000 запросов и 1 GB загрузок в день; тяжёлые или частые запросы могут быть отклонены |
| OpenTripMap | `https://api.opentripmap.com/0.1/ru/places/radius` | `OPENTRIPMAP_API_KEY` | До 12 сырых мест в радиусе 7 км для каждого из максимум 8 финальных кандидатов; после нормализации показывается до 5 | База заявлена под ODbL и агрегирует открытые источники. Лимиты конкретного API key/тарифа не зафиксированы в коде и должны быть подтверждены в кабинете провайдера |
| OSRM Route API | `https://router.project-osrm.org/route/v1/driving/{coordinates}` или `ROUTING_API_BASE_URL` | Нет для demo; зависит от собственного endpoint | Автомобильный маршрут для максимум 8 финальных кандидатов; `overview=false`, timeout 6 с, максимум 3 одновременных вызова, TTL-cache 30 минут/500 записей | Публичный сервер заявлен как demo и не даёт SLA. Для production требуется собственный OSRM или контрактный поставщик. Маршрутизация основана на OpenStreetMap; сохранять attribution |
| OpenStreetMap website | `https://www.openstreetmap.org/` | Нет | Пользовательская ссылка на карту, тайлы не встраиваются | В footer есть указание OpenStreetMap. При будущем встраивании карты отдельно проверить tile usage policy и корректную attribution |

## Техническая конфигурация после Спринта 3

- Общий timeout: 9 секунд; Overpass: 20 секунд. Отмена клиентского запроса передаётся внешним запросам.
- Контролируемые retry разрешены только политикой общего HTTP-клиента; Overpass POST включён явно.
- Проверяются HTTP-статус, JSON, размер ответа (до 1 MB) и runtime-схема DTO.
- Общий `User-Agent` содержит URL репозитория и переопределяется через `APP_USER_AGENT`.
- Next.js revalidation задана как 1 800 секунд для всех запросов через общий helper, но фактическое поведение POST-запроса Overpass следует проверить отдельно.
- OpenTripMap key передаётся в query string. Структурированный logger редактирует `apikey` и другие секретные параметры.
- OSRM получает координаты в порядке `longitude,latitude`. Ответ валидируется, метры/секунды нормализуются в км/минуты. Ошибка отдельного маршрута даёт `source: estimate` и пользовательское предупреждение, но не отменяет рекомендации.
- OpenTripMap вызывается с concurrency limit 3 только для восьми финальных направлений. Нормализованный результат кэшируется на 30 минут, fallback — на 5 минут; cache ограничен 500 записями и объединяет одинаковые in-flight запросы.
- Внешние `kinds` не выходят за границу адаптера/сервиса: Attractions Service преобразует их в `nature`, `city`, `culture`, удаляет пустые и повторяющиеся места и задаёт детерминированный activity-first порядок.
- Статусы `live`, `partial`, `fallback` передаются в API. Пустой ответ/ошибка провайдера дают явно подписанные общие идеи; `REQUEST_CANCELLED` не маскируется fallback.
- Поиск города начинается только после паузы ввода 300 мс. Новый ввод и размонтирование UI отменяют активный geocoding-запрос; generation guard не позволяет позднему ответу изменить актуальные подсказки.

## Источники

- Open-Meteo Terms: https://open-meteo.com/en/terms
- Open-Meteo Licence: https://open-meteo.com/en/license
- Open-Meteo Forecast docs: https://open-meteo.com/en/docs
- Open-Meteo Geocoding docs: https://open-meteo.com/en/docs/geocoding-api
- Overpass API: https://wiki.openstreetmap.org/wiki/Overpass_API
- OpenTripMap API: https://dev.opentripmap.org/
- OSRM Route API: https://github.com/Project-OSRM/osrm-backend/blob/master/docs/http.md
- OSRM backend и demo server: https://github.com/Project-OSRM/osrm-backend
