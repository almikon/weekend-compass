# Авторизация и пользовательские данные

## Настройка

1. Задайте `BETTER_AUTH_SECRET` (минимум 32 случайных байта), `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` и `DATABASE_URL`. Этого достаточно для email/password.
2. Для Google создайте OAuth 2.0 Client ID типа Web application. Callback URL: `${BETTER_AUTH_URL}/api/auth/callback/google`. Задайте `GOOGLE_CLIENT_ID` и `GOOGLE_CLIENT_SECRET`.
3. Выполните `npm run db:migrate`.

Если `DATABASE_URL` или `BETTER_AUTH_SECRET` отсутствует, гостевой поиск работает, а попытка входа завершается безопасным `503` без утечки конфигурации. Если отсутствуют только Google credentials, email/password продолжает работать, а кнопка Google не показывается.

Email/password использует встроенное хеширование Better Auth; plaintext-пароль не сохраняется. Длина пароля ограничена 10–128 символами. Google и credential account связываются в одного пользователя только при совпадении email; разные email автоматически не связываются.

## Endpoints

| Endpoint | Назначение | Защита |
| --- | --- | --- |
| `/api/auth/*` | Google callback, email sign-up/sign-in, session, logout | Better Auth: password hashing, OAuth state, origin/callback allowlist, rate limit |
| `GET /api/profile` | настройки текущего пользователя | server-side DB session |
| `PUT /api/profile` | сохранить настройки | DB session, JSON-only, same-origin, Zod allowlist |
| `GET /api/profile/export` | JSON-экспорт аккаунта, настроек и собственных поисков | DB session, owner predicate, `no-store` |
| `DELETE /api/profile` | удалить аккаунт | DB session, same-origin, явная фраза `УДАЛИТЬ` |

Owner ID никогда не читается из body. Repository получает его только из проверенной сессии. Экспорт не содержит OAuth tokens, session tokens, IP, User-Agent, analytics events, request IDs или логов.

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

До публичной beta нужен email delivery для подтверждения адреса и восстановления пароля. Базовые регистрация и вход не зависят от почтового провайдера, но production-процесс восстановления аккаунта без него неполон.
