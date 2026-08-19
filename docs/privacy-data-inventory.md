# Data inventory

| Данные | Класс / цель | Где / получатель | Retention / deletion |
| --- | --- | --- | --- |
| точные координаты, город, даты, preferences | sensitive location / поиск | process; Open‑Meteo, Overpass, OSRM, OpenTripMap | response/search history до 90 дней; provider logs по их policy |
| IP/network ID | online identifier / security | edge, rate-limit HMAC, providers | raw IP не хранится приложением; edge/provider policy |
| email/name, password hash или Google ID, session cookie | account / contract-security | PostgreSQL, Google OAuth при выборе | до удаления аккаунта/session expiry |
| verification/reset records, auth-email delivery metadata | account security | PostgreSQL, Resend | token TTL 1 час; provider metadata по договору, без полного email в application logs |
| active session timestamps, fresh-auth proof | account security | PostgreSQL, HttpOnly cookie | session expiry; fresh proof 10 минут; IP/User-Agent не собираются |
| passkey public credential/AAGUID, encrypted TOTP secret/recovery codes | opt-in account security | PostgreSQL, local authenticator app/device | до удаления credential или аккаунта; secrets/codes не экспортируются и не логируются |
| history/favorites/feedback | user content / requested feature | PostgreSQL | до 90 дней или удаления |
| search/anonymous/event IDs | pseudonymous analytics / consent | PostgreSQL | до 90 дней |
| request/trace IDs, logs | diagnostics/security | OTLP/backend | proposed 30 days; no coordinates/payload |
| Redis cache | derived operational data | Redis | TTL minutes/hours; account deletion does not rely on cache identity |
| encrypted backups | recovery | managed DB, off-site region | daily 30 days, monthly 12 months; deletion ages out |

Regions, operator, support/privacy contact, lawful bases and international transfer mechanism require owner/legal approval. Access: least-privilege production operators; no production data in preview/staging.
