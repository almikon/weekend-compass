# Deployment runbook

CI имеет required jobs `quality`, `integration`, `browser`, `dependency-review`: Node 20.19.4, `npm ci`, lint/typecheck/unit/build, PostgreSQL 16 + Redis 7 integration, Playwright/axe. Диагностика Playwright загружается только при падении на 7 дней. Workflow имеет read-only default permissions, timeout и отменяет устаревшие CI runs.

Deploy строит SBOM/provenance OCI image `ghcr.io/<repo>:<sha>`. Staging валидирует environment без печати значений, отдельно применяет `drizzle-kit migrate`, вызывает защищённый deployment webhook с immutable image и выполняет `/api/health/ready` smoke с реальными PostgreSQL/Redis probes. Production повторяет ту же последовательность только после manual dispatch и approval GitHub Environment.

Миграции обязаны быть backward-compatible: expand → deploy readers/writers → backfill → contract отдельным одобренным релизом. Никаких reset/drop в workflow. При partial failure приложение остаётся на прежнем image; совместимую миграцию оставляют и исправляют roll-forward.

Branch protection для `main`: запрет force-push/delete, минимум один review, dismiss stale reviews, required up-to-date checks `quality`, `integration`, `browser`, `dependency-review`. Настройка выполняется владельцем репозитория, потому что local git credentials не дают административного API-доступа.

Account deploy audit: отдельные Google OAuth clients и Resend keys для staging/production; exact callback `<BETTER_AUTH_URL>/api/auth/callback/google`; verified domain/consent publish status; SPF/DKIM/DMARC; secure cookies/HSTS; `rediss://` с auth; trusted-proxy contract; passkey RP origin. `BETTER_AUTH_SECRET` ротируется overlap-процедурой с принудительным отзывом старых сессий в объявленное окно. `npm run env:check` проверяет наличие/согласованность без печати значений. После миграции 0003 smoke: real email, Google, passkey, TOTP, revoke, export v2, delete disposable account; evidence link/date в change record.
