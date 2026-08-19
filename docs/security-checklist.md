# Security checklist

- [ ] Production passkey RP ID/origin совпадают с verified domain; preview использует отдельный RP ID.
- [ ] Миграция 0003 применена, backup/restore drill пройден до включения passkey/2FA.
- [ ] Recovery codes отсутствуют в logs, telemetry, email и export contract tests.
- [ ] Virtual authenticator и реальный staging passkey smoke пройдены.
- [ ] TOTP lockout и одноразовый recovery code проверены на общей БД/Redis rate limit.
- [x] Auth/email/product metrics имеют только bounded labels и redaction contract tests.
- [x] Export v2 исключает provider/session/passkey/TOTP secrets и direct identifiers сверх запрошенного profile email/name.
- [x] Deletion drill отказывается работать без isolated database с именем `*_test`.
- [ ] Dated staging OAuth/email/outage/load/deletion/restore evidence приложено к release record.

- [x] Публичные cost-sensitive endpoints имеют отдельные rate-limit policy.
- [x] Redis fixed-window update атомарен; concurrent unit test проходит.
- [x] Redis unavailable приводит к явно более строгому local fallback.
- [x] 429 содержит JSON, request ID, Retry-After и RateLimit headers.
- [x] Body ограничен до полного JSON parse; malformed JSON даёт 400, oversized — 413.
- [x] Search/profile/analytics schemas имеют диапазоны, длины и strict unknown-field policy.
- [x] Payload не может задать provider URL; production egress assumptions документированы.
- [x] Cookie mutations проверяют Origin/content type; wildcard credentialed CORS отсутствует.
- [x] Better Auth сохраняет state/origin/callback protections и secure cookie policy.
- [x] CSP, nosniff, referrer, permissions, frame protection и production HSTS настроены.
- [x] Секреты не отправляются клиенту и не попадают в rate-limit keys/logs.
- [x] Trusted proxy выключен по умолчанию и требует закрытого origin.
- [x] `npm audit`: 0 critical, 0 high; moderate findings классифицированы.
- [ ] Перед публичной beta включить CDN/WAF rate limiting и закрыть прямой origin.
- [ ] В production задать `RATE_LIMIT_HMAC_SECRET`, Redis TLS/auth и alerts на fallback.
- [ ] Ограничить outbound egress allowlist провайдеров.

## Dependency audit 2026-07-21

`npm audit` после patch-update Next/React: 0 critical, 0 high, 6 moderate. PostCSS advisory находится в bundled dependency Next 16.2.11; npm ошибочно предлагает несовместимый downgrade Next 9.3.3, поэтому force-fix не применён. Остальные moderate — dev-only цепочка старого esbuild внутри `drizzle-kit`; advisory касается доступного извне development server, который не запускается в production. Предлагаемый downgrade `drizzle-kit` 0.31 → 0.18 несовместим. Следить за upstream patch; dev server не публиковать наружу.
