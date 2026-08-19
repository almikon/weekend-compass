# Account operations, SLO и evidence

Версия: 2026-08-19. Владельцы по роли: production — `weekend-compass-oncall`; support — `support-lead`; privacy/deletion — `privacy-owner`; security incidents — `security-oncall`. Конкретные люди и защищённые каналы назначаются в deployment system, не в репозитории.

## SLO и dashboard

- sign-in availability: 99.9% за 30 дней, исключая явные user errors; alert при success rate ниже 95% 10 минут;
- p95 sign-in ≤ 2 s без внешнего OAuth UI; verification email provider acceptance ≥ 99% и p95 ≤ 3 s;
- reset acceptance ≥ 99%; account deletion transaction failure = 0;
- readiness auth/DB/Redis 100% после deploy; email/Google degradation не делает guest search unavailable.

Dashboard `observability/grafana-dashboard.json` показывает только агрегаты по фиксированным operation/method/outcome/purpose/event. Запрещены email или его hash, owner/provider subject, session/token/code, точный IP, URL и provider body. Product funnel принимается `/api/analytics/account` только с существующим consent и хранит только счётчик события. LocalStorage-маркер обеспечивает семантику first на браузере и удаляется вместе с browser storage; он не является server identity.

## Evidence 2026-08-19

- unit/type/lint/build и Playwright/axe: локальный CI-equivalent run;
- redaction contract: `lib/logger.test.ts`, `lib/observability.test.ts`, `lib/auth-observability.test.ts`;
- export v2/deletion cascade: repository contract и integration drill;
- dashboard/alerts/runbooks: versioned repository artifacts.

Real Resend, Google OAuth, WebAuthn device, PostgreSQL deletion drill, restore/load tests требуют staging credentials и изолированной инфраструктуры. До соответствующих dated links в change record они остаются go-live blockers.

## Rollout и rollback

Сначала включить OTLP technical metrics, затем alerts с высокими thresholds и собрать 7-дневный baseline. Product funnel включается независимо и только при consent. При PII incident остановить OTLP exporter и analytics endpoint, ограничить доступ к telemetry, сохранить минимальное forensic evidence и ротировать затронутые credentials; auth/rate limits/session storage продолжают работать.
