# Итоги Спринта 16

Публичный API получил атомарный distributed fixed-window limiter в Redis и более строгий process-local fallback. Политики разделены по стоимости и риску; 429 унифицирован и содержит request/correlation ID и стандартные заголовки. Клиентская идентичность HMAC-хэшируется, forwarded headers по умолчанию не доверяются.

Входные JSON body читаются bounded stream до parse. Search-схема стала strict, существующие ограничения координат, дат, radius, enum и строк сохранены. Cookie-auth мутации защищены same-origin проверкой; provider URL остаются server-only. Добавлены CSP, nosniff, referrer/permissions/frame policy и production HSTS.

| Проверка | Результат |
| --- | --- |
| Rate limit/reset/concurrency/policies/Redis failure/429 | unit tests |
| Body 400/413, validation boundaries, SSRF через extra fields | unit/route tests |
| CSP и CORS | smoke/unit tests |
| Dependency audit | 0 critical, 0 high; 6 moderate классифицированы в checklist |
| Full quality gate | lint, typecheck, tests, audit, build |

Подробности: [security.md](security.md) и [security-checklist.md](security-checklist.md).
