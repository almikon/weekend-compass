# Observability

`instrumentation.ts` включает OTLP/HTTP только при `OTEL_EXPORTER_OTLP_ENDPOINT`. Trace/span ID, HTTP `requestId` и продуктовый `searchId` различны: search span связывает их, лог автоматически получает активные trace/span IDs. `searchId` не используется как metric label.

Spans: `api.search`, `search.candidates`, `search.weather`, `search.routing`, `search.attractions`. Метрики имеют только фиксированные outcome/provider/fallback/cache labels: search count/duration histogram и provider calls/duration; существующие structured signals покрывают cache/cost/rate-limit/dependencies.

Dashboard source — `observability/grafana-dashboard.json`, alert policy — `observability/alerts.yml`. Staging verification: выполнить success и controlled provider failure, связать log → requestId → traceId → searchId, проверить fallback/error path. В trace/log поискать `latitude`, `longitude`, `cookie`, `@`, query tokens — совпадений быть не должно.
