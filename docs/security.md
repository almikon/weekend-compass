# Безопасность публичного API

Спринт 16 вводит прикладной контур защиты. Он дополняет, но не заменяет rate limiting и DDoS-защиту на CDN/WAF.

## Threat model

| Угроза | Контроль |
| --- | --- |
| Abuse и усиление стоимости | Отдельные лимиты для search, geocode, analytics, auth и операций аккаунта; Redis-счётчик атомарен |
| Oversized/malformed JSON | `Content-Length` проверяется до чтения, поток читается с верхней границей; ответ 413/400 |
| Brute force auth | Общий auth limiter перед Better Auth и встроенный limiter Better Auth как второй слой |
| Enumeration | Одинаковые безопасные 401/404, без раскрытия принадлежности объекта другому пользователю |
| CSRF/CORS/open redirect | Мутации требуют JSON и trusted Origin; wildcard CORS отсутствует; Better Auth проверяет state, trusted origins и callback |
| SSRF | Provider URL не принимается в payload; URL задаются серверной конфигурацией, search-схема strict |
| Credential leakage | Секреты только в server env, логи редактируются, ключ rate limit — HMAC, полный IP не хранится |
| Clickjacking/XSS/MIME confusion | CSP, `frame-ancestors`, `X-Frame-Options`, nosniff и ограниченные browser capabilities |

## Политики rate limiting

Fixed window начинается атомарно командой Lua (`INCR`, `PTTL`, `PEXPIRE`) в Redis. Ключ имеет вид `weekend-compass:v1:rate-limit:<policy>:<hmac>`. Ответ 429 содержит безопасный JSON, `Retry-After`, `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset` и `X-Request-Id`.

| Policy / маршруты | Redis | Аварийный локальный лимит | Окно |
| --- | ---: | ---: | ---: |
| search — `POST /api/search` | 10 | 5 | 1 мин |
| geocode — `GET /api/geocode` | 60 | 30 | 1 мин |
| analytics — события | 120 | 60 | 1 мин |
| auth — login/callback/verification | 20 | 10 | 1 мин |
| account — удаление аккаунта/истории/избранного | 5 | 3 | 1 ч |
| read — профиль, история, избранное, summary | 120 | 60 | 1 мин |

При отсутствии или ошибке Redis каждый процесс включает более строгий bounded local limiter. Это не обеспечивает глобальную квоту между replicas, но дорогой search и auth не остаются без защиты. Redis circuit breaker повторяет попытку через 30 секунд.

## Идентификация клиента и proxy

По умолчанию приложение **не доверяет** `X-Forwarded-For`/`X-Real-IP`: используется HMAC от минимального browser fingerprint, а для вошедшего пользователя также от user id. В production нужно задать отдельный `RATE_LIMIT_HMAC_SECRET` длиной не менее 32 случайных байт.

`TRUSTED_PROXY=true` разрешён только если единственная точка входа — управляемый reverse proxy/CDN, который удаляет входящие forwarded headers и сам записывает проверенный client IP первым значением. Прямой доступ к origin должен быть закрыт firewall/security group. При иной топологии нужен адаптер конкретной платформы, а не доверие произвольной цепочке.

## Body, CORS, CSRF и SSRF

- Search принимает до 16 KiB, analytics до 8 KiB, auth до 32 KiB, небольшие account payload — до 1–8 KiB.
- Zod-схемы ограничивают координаты, forecast horizon, radius, enum, числа, длины строк/массивов и запрещают лишние поля.
- API same-origin: `Access-Control-Allow-Origin: *` не выдаётся. Cookie-auth мутации требуют allowlisted `Origin` и `application/json`.
- Настраиваемый `ROUTING_API_BASE_URL` является server-only. В production разрешён только HTTPS endpoint под контролем оператора; egress следует ограничить allowlist адресов Open-Meteo, Overpass, OSRM и OpenTripMap.

## Security headers

CSP разрешает ресурсы приложения и OpenFreeMap, запрещает objects и framing. Production включает HSTS и upgrade insecure requests. `unsafe-inline` пока нужен Next.js hydration/styles; CSP проверяется smoke-тестом и должна ужесточаться через nonce при переходе на собственную прокси/CSP-инфраструктуру.
