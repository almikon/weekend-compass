# Кэширование и стоимость внешних API

Спринт 15 добавляет необязательный Redis L2 за интерфейсом `CachePort`. Доменный ranking не знает о Redis. При пустом `REDIS_URL` L2 становится noop, а существующие bounded L1-кэши погоды, маршрутов и мест продолжают работать. Ошибка Redis также считается cache miss: поиск не прерывается.

## Ключи и TTL

| Данные | Namespace/provider | Параметры ключа | L2 TTL | Fallback/negative TTL |
| --- | --- | --- | --- | --- |
| Геокодирование | `v1:geocode:open-meteo` | нормализованный query (в ключе только SHA-256 digest) | 24 часа | пустой ответ: 5 минут |
| Кандидаты | `v1:candidates:overpass-v1` | точные origin coordinates, radius | 6 часов | встроенный каталог: 5 минут |
| Прогноз | `v1:weather:open-meteo` | координаты до 4 знаков, отсортированные даты | 5 минут | ошибки не кэшируются |
| Места | `v1:places:opentripmap-v1` | координаты до 5 знаков, activity | 30 минут | общие идеи: 5 минут |
| Маршрут | `v1:route:osrm-driving-v1` | обе пары координат до 5 знаков | 24 часа | локальная оценка L1: 5 минут |

Ключ имеет вид `weekend-compass:<schema-version>:<kind>:<provider>:<digest>`. Stable JSON сортирует поля, поэтому порядок свойств не влияет на digest. Ключи не содержат URL, API keys, cookies, session/search IDs и пользовательские предпочтения, которые не влияют на конкретный provider response. Version bump логически инвалидирует старые записи без массового `SCAN/DEL`.

## Lookup, память и stampede

Порядок: bounded process-local L1 → Redis L2 → provider. L1 использует LRU-подобное обновление порядка и максимум 500 записей на сервис. Запись в L2 выполняется только после runtime-проверки Zod. Невалидный JSON или payload удаляется и считается miss.

На L2 miss процесс получает Redis lease через `SET NX PX` (по умолчанию 15 секунд). Проигравшие ждут до 2 секунд и перечитывают значение каждые 50 мс. Lock освобождается Lua-скриптом только при совпадении случайного token; TTL исключает deadlock при падении процесса. Внутри процесса сохраняется in-flight dedup.

Redis client использует connect timeout 500 мс, отключённый автоматический reconnect и 30-секундный circuit break после ошибки. Это исключает reconnect storm. Ошибки provider не записываются; fallback имеет отдельный короткий TTL.

## Метрики и стоимость

Для каждого cache kind считаются `hit`, `miss`, `stale`, `invalid`, `lockAcquired`, `lockContended`, `redisError`, `fallback`, `providerCallSaved`. Реальные HTTP-вызовы считаются в request context по provider и логируются событием `search_external_api_cost` с `searchId`, total и cache snapshot. Тарифы используемых публичных/опциональных providers не зафиксированы, поэтому `estimatedCost=null`, `costStatus=unknown`; выдуманной денежной оценки нет.

## Локальный запуск и диагностика

```bash
docker compose up -d redis
```

`REDIS_URL=redis://localhost:6379` включает L2. Удаление переменной проверяет degraded mode. `GET /api/health` показывает `cache.mode`, но не раскрывает URL. Для integration suite задаётся отдельный `REDIS_TEST_URL`; тест удаляет только ключи со своим уникальным prefix и никогда не очищает обычный `REDIS_URL`.
