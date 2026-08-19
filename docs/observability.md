# Observability

`instrumentation.ts` включает OTLP/HTTP только при `OTEL_EXPORTER_OTLP_ENDPOINT`. Trace/span ID, HTTP `requestId` и продуктовый `searchId` различны: search span связывает их, лог автоматически получает активные trace/span IDs. `searchId` не используется как metric label.

Spans: `api.search`, `search.candidates`, `search.weather`, `search.routing`, `search.attractions`. Метрики имеют только фиксированные outcome/provider/fallback/cache labels: search count/duration histogram и provider calls/duration; существующие structured signals покрывают cache/cost/rate-limit/dependencies.

Dashboard source — `observability/grafana-dashboard.json`, alert policy — `observability/alerts.yml`. Staging verification: выполнить success и controlled provider failure, связать log → requestId → traceId → searchId, проверить fallback/error path. В trace/log поискать `latitude`, `longitude`, `cookie`, `@`, query tokens — совпадений быть не должно.

Auth telemetry добавляет bounded labels `operation`, `method`, `outcome`; email — `purpose/provider/outcome`; consented account funnel — только enum `event`. Dashboard покрывает sign-in password/Google/passkey, auth latency, email outcome/latency, funnel и deletion failures. Readiness возвращает только component status: email проверяется по конфигурации и последнему факту доставки, без probe-писем; Google — по наличию пары credentials и canonical callback. Политика SLO/evidence — `docs/account-operations.md`.
