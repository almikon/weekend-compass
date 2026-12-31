# Deployment runbook

**Фактический путь на 31.12.2026.** В [двух согласованных выпусках](current-state.md) образ `linux/amd64` собирали из Git локально, сверяли контрольную сумму архива и загружали на сервер. В проекте Compose `weekend-compass` (`compose.yaml`, затем `app.compose.yaml`) закреплён образ `weekend-compass:6e3c92b909e5`. Предыдущий — `weekend-compass:95bc41b`. Обновляли только `app`, сохранив PostgreSQL и Redis. Перед следующим выпуском заново сверить фактический образ и конфигурацию.

Ниже описан путь через GitHub Actions. Для этих выпусков его не использовали. Сборка `deploy.yml` меняет общий тег `server-test` даже без развёртывания. Изоляция staging и проверка отката остаются в [#4](https://github.com/almikon/weekend-compass/issues/4). Для нового развёртывания требуется отдельное согласование.

CI запускает `quality`, `integration`, `browser`, `dependency-review`: Node 22.24.0, `npm ci`, lint/typecheck/unit/build, PostgreSQL 16 + Redis 7 integration, Playwright/axe. Диагностика Playwright загружается только при падении на 7 дней. Workflow имеет read-only default permissions, timeout и отменяет устаревшие CI runs.

Deploy строит SBOM/provenance OCI image `ghcr.io/<repo>:<sha>`. Staging валидирует environment без печати значений, отдельно применяет `drizzle-kit migrate`, вызывает защищённый deployment webhook с immutable image и выполняет `/api/health/ready` smoke с реальными PostgreSQL/Redis probes. Production повторяет ту же последовательность только после manual dispatch и approval GitHub Environment.

Миграции обязаны быть backward-compatible: expand → deploy readers/writers → backfill → contract отдельным одобренным релизом. Никаких reset/drop в workflow. При partial failure приложение остаётся на прежнем image; совместимую миграцию оставляют и исправляют roll-forward.

Защита `main` распространяется на администраторов: изменения через PR с актуальной базой, закрытыми обсуждениями и успешными `quality`, `integration`, `browser`, `dependency-review`. Запрещены force-push и удаление ветки. Для единственного участника с правом записи требуется 0 сторонних одобрений. Когда появится второй рецензент, включить обязательное одобрение и сброс устаревших ревью.

Account deploy audit: отдельные Google OAuth clients и Resend keys для staging/production; exact callback `<BETTER_AUTH_URL>/api/auth/callback/google`; verified domain/consent publish status; SPF/DKIM/DMARC; secure cookies/HSTS; `rediss://` с auth; trusted-proxy contract; passkey RP origin. `BETTER_AUTH_SECRET` ротируется overlap-процедурой с принудительным отзывом старых сессий в объявленное окно. `npm run env:check` проверяет наличие/согласованность без печати значений. После миграции 0003 smoke: real email, Google, passkey, TOTP, revoke, export v2, delete disposable account; evidence link/date в change record.
