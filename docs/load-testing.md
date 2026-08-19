# Нагрузочное тестирование

Никогда не направлять этот набор на public providers или production без письменного разрешения. Запустить `npm run load:mock`, затем приложение с `APP_ENV=staging PROVIDER_MOCK_BASE_URL=http://127.0.0.1:4100 OPENTRIPMAP_API_KEY=synthetic npm run dev`; после этого `k6 run load/k6-search.js`.

Профили: default mixed/cached; `SCENARIO=max`; `SCENARIO=geocode-burst`; slowdown — `MOCK_PROVIDER_DELAY_MS=1500`; errors — `MOCK_PROVIDER_ERROR=true`; Redis/PostgreSQL degradation — не задавать URLs или остановить только test services. Для soak: `DURATION=60m RATE=120` (rate измеряется в минуту). Собирать p50/p95/p99, throughput/errors, RSS/CPU/event-loop, pool/Redis latency, fan-out/cache metrics одним и тем же сценарием до/после.

Текущая машина не имеет k6 и Docker, поэтому численный server baseline не выдумывается: зафиксирована проверяемая методика и functional fan-out evidence. Первый staging прогон становится baseline; оптимизация принимается только при повторе идентичного profile/seed.
# Account resilience scenarios

In staging run burst sign-in/reset/resend, repeated invalid password/TOTP, concurrent revoke/delete, Redis unavailable, email timeout, Google cancel/outage, DB pool saturation and deploy during callback. Assert strict local limiter on Redis failure, bounded provider timeout, no session after partial auth, deletion transaction atomicity, and guest `/` plus search remain available during email/Google degradation. Do not use real user addresses or credentials; synthetic accounts only. Record aggregate rate/error/p50/p95 and deployment SHA, never payloads.
