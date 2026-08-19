# Авторизация и пользовательские данные

## Настройка

1. Задайте `BETTER_AUTH_SECRET` (минимум 32 случайных байта), `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` и `DATABASE_URL`.
2. Для production email/password включите `AUTH_EMAIL_ENABLED=true`, задайте подтверждённый `AUTH_EMAIL_FROM` и `RESEND_API_KEY`. В development безопасный noop не отправляет писем и не мешает гостевому поиску.
3. Для Google создайте OAuth 2.0 Client ID типа Web application. Callback URL: `${BETTER_AUTH_URL}/api/auth/callback/google`. Задайте `GOOGLE_CLIENT_ID` и `GOOGLE_CLIENT_SECRET`.
4. Выполните `npm run db:migrate`.

Если `DATABASE_URL` или `BETTER_AUTH_SECRET` отсутствует, гостевой поиск работает, а попытка входа завершается безопасным `503` без утечки конфигурации. Если отсутствуют только Google credentials, email/password продолжает работать, а кнопка Google не показывается.

Email/password использует встроенные verification/reset tokens и хеширование Better Auth; plaintext-пароль не сохраняется. Длина пароля ограничена 10–128 символами. Полноценная сессия появляется только после подтверждения email. Reset-токен одноразовый, действует по умолчанию час и отзывает прежние сессии. Google и credential account связываются в одного пользователя только при совпадении email; разные email автоматически не связываются.

Автоматическое связывание отключено. Google подключается явно из account center после fresh reauthentication; `updateUserInfoOnLink` выключен. Клиент не получает provider subject или OAuth tokens, а последний способ входа нельзя отключить. Политика закреплена в ADR 0010.

## Endpoints

| Endpoint | Назначение | Защита |
| --- | --- | --- |
| `/api/auth/*` | Google callback, email sign-up/sign-in, session, logout | Better Auth: password hashing, OAuth state, origin/callback allowlist, rate limit |
| `GET /api/profile` | настройки текущего пользователя | server-side DB session |
| `PUT /api/profile` | сохранить настройки | DB session, JSON-only, same-origin, Zod allowlist |
| `GET /api/profile/export` | JSON-экспорт аккаунта, настроек и собственных поисков | DB session, owner predicate, `no-store` |
| `DELETE /api/profile` | удалить аккаунт | DB session, same-origin, явная фраза `УДАЛИТЬ` |
| `GET /api/account/security` | masked account summary | DB session, safe field allowlist, `no-store` |
| `POST /api/account/reauth/complete` | свежая password reauthentication | DB session, JSON/same-origin, отдельный rate limit |

Owner ID никогда не читается из body. Repository получает его только из проверенной сессии. Экспорт не содержит OAuth tokens, session tokens, IP, User-Agent, analytics events, request IDs или логов.

Смена пароля, полный экспорт и удаление требуют сессию не старше `AUTH_FRESH_SESSION_MAX_AGE_SECONDS` (default 600) либо успешную повторную проверку текущего пароля. Fresh proof подписан для конкретного server session token, хранится в отдельной HttpOnly cookie и не заменяет основную сессию. UI не получает внутренние user/provider ids.

Account center показывает безопасную metadata активных сеансов и использует штатные Better Auth endpoints для смены пароля и отзыва. IP и User-Agent намеренно не собираются. Удаление выполняется транзакцией репозитория, а auth cookie очищается штатным `signOut`, без ручного конструирования имени cookie.

Смена email отправляет verification на новый адрес; до подтверждения основным остаётся старый. Конфликт адреса получает нейтральный success contract Better Auth. Установка первого пароля Google-only аккаунту выполняется только server-only API с owner из сессии.

Passkeys и TOTP подключены официальными plugins и описаны в `docs/passkeys-2fa.md`. Схема `auth_passkeys`/`auth_two_factors` и `users.two_factor_enabled` создаётся миграцией 0003. Секреты TOTP, public-key credentials и recovery codes не возвращаются account summary и не входят в экспорт.

Экспорт schema v2 требует fresh session и `no-store`: account name/email/created/verified, provider names, безопасные session timestamps, preferences/favorites/searches и security flags. Provider ids/tokens, password hash, session token/IP/User-Agent, passkey credential и TOTP/recovery secrets исключены contract test.

То же правило применяется к `/api/favorites` и `/api/history`: favorite snapshot
создаётся только из результата собственного поиска, а чтение, удаление, очистка
и repeat всегда содержат owner predicate. Для чужого ID возвращается тот же
`404`, что и для отсутствующего.

## Privacy и жизненный цикл

Хранятся email, password hash только для credential account, provider/account IDs, необязательные Google name/image, opaque session и настройки поездок. Телефон, адрес, дата рождения, точные координаты профиля, IP и User-Agent не собираются. Поиск хранится в privacy-minimized виде, как описано в `docs/database.md`.

Logout удаляет текущую серверную сессию. Удаление аккаунта каскадно удаляет user/account/session/preferences; связь `searches.user_id` становится `NULL`, после чего стандартный retention удаляет поиски. Повторное repository-удаление возвращает `false`; повторный HTTP-запрос с уже инвалидированной cookie получает 401 и ничего не меняет.

## Security checklist

- только HTTPS в production, secure cookies;
- точный `BETTER_AUTH_URL`, без wildcard trusted origins;
- Google OAuth secret и auth secrets — только secret store;
- не отключать CSRF/origin checks;
- при компрометации отозвать OAuth secret, инвалидировать sessions и ротировать `BETTER_AUTH_SECRETS`;
- distributed limiter Спринта 16 использует общий Redis; перед production задать HMAC secret, trusted-proxy contract и инфраструктурный WAF/CDN limit.

Auth-письма отправляются через изолированный Resend adapter в фоновой задаче. Логи содержат только template id, provider request id и домен получателя. Preview не должен использовать реальные адреса. При сбое доставки verification/reset временно деградируют, но гостевой поиск остаётся доступен.
