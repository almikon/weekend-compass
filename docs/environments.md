# Окружения

Цель — OCI-совместимый long-running Node 20 runtime в одном primary region рядом с PostgreSQL. Это сохраняет pooling, background cleanup и Redis semantics; Kubernetes не требуется. Образ слушает `$PORT`, работает непривилегированным пользователем и содержит standalone Next.js server.

| Среда | Данные | Analytics/auth | Поставка |
| --- | --- | --- | --- |
| preview | ephemeral/demo, без production writes | analytics off, отдельный callback | PR CI; hosting preview подключается без production secrets |
| staging | отдельные PostgreSQL и Redis | отдельный dataset, OAuth app/domain/keys | ручной dispatch; production всегда проходит через staging |
| production | production PostgreSQL и Redis | production dataset и OAuth app | ручной dispatch + approval |

Для staging/production GitHub Environment хранит secrets `DATABASE_URL`, `REDIS_URL`, `BETTER_AUTH_SECRET`, `RATE_LIMIT_HMAC_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY`, `DEPLOY_TOKEN`, `DEPLOY_WEBHOOK_URL`; variables — `APP_URL`, `APP_USER_AGENT`, `DEPLOYMENT_REGION`, `ROUTING_API_BASE_URL`, `AUTH_EMAIL_ENABLED`, `AUTH_EMAIL_FROM`, `AUTH_PASSKEY_ENABLED`, `AUTH_PASSKEY_RP_ID`, `AUTH_PASSKEY_ORIGIN`, `AUTH_2FA_ENABLED`. Значения между средами не переиспользуются. Untrusted PR не выполняет deployment jobs и не получает environment secrets.

Deployment webhook получает immutable image tag. Те же runtime-переменные должны быть настроены в оркестраторе/контейнере сервера: GitHub job проверяет конфигурацию и выполняет миграции, но не встраивает secrets в image.
