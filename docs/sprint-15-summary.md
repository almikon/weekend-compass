# Итоги Спринта 15

Добавлен общий `CachePort`, Redis-адаптер и graceful noop L2. Все пять дорогих provider paths используют versioned deterministic keys, runtime validation и распределённый lease lock. Существующие bounded L1 и concurrency limits сохранены.

| Тип | TTL | Короткий TTL |
| --- | ---: | ---: |
| geocode | 24 ч | empty 5 мин |
| candidates | 6 ч | fallback 5 мин |
| weather | 5 мин | ошибки не кэшируются |
| places | 30 мин | fallback 5 мин |
| route | 24 ч | estimate L1 5 мин |

При выключенном или недоступном Redis поиск идёт через L1/provider. Connect timeout равен 500 мс, автоматический reconnect отключён, после ошибки действует 30-секундный circuit break. Повреждённые записи удаляются. Lease живёт 15 секунд, token-safe Lua release не снимает чужой lock.

Метрики разделены по cache kind и включают hit/miss, stale/invalid, lock contention, Redis fallback и saved provider calls. На каждый `searchId` структурированный лог показывает фактические HTTP call counts; стоимость явно `unknown`, поскольку подтверждённых тарифов нет.

Unit suite проверяет key/version, L2 hit, TTL, invalid payload, stampede, Redis unavailable, отсутствие cache для ошибок и метрики. Redis integration test проверяет реальный TTL/lock при `REDIS_TEST_URL`.
