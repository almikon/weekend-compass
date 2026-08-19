# ADR 0008: Better Auth и серверные сессии

- Статус: изменено 2026-08-19
- Дата: 2026-07-21

## Контекст

Приложению нужна необязательная авторизация в Next.js 16: гостевой поиск не должен зависеть от auth-провайдера, а профиль, экспорт и удаление данных требуют немедленно отзываемых серверных сессий. Собственные пароли и криптография исключены.

## Решение

Используем Better Auth 1.6 с официальным Next.js handler и Drizzle adapter. Доступны Google OAuth и встроенный email/password. GitHub OAuth удалён. Пароль хешируется Better Auth и хранится только в provider account; собственная криптография приложения не используется. В БД хранятся минимальные identity-поля, provider account и сессия. IP и User-Agent намеренно отключены/обнуляются.

Google OAuth необязателен для локальной разработки: без `GOOGLE_CLIENT_ID` и `GOOGLE_CLIENT_SECRET` интерфейс оставляет только email/password. В staging/production обе Google-переменные обязательны. При совпадении подтверждённого Google email Better Auth связывает способы входа с одним пользователем; аккаунты с разными email не объединяются.

Сессия opaque, хранится в PostgreSQL и связывается с подписанной `HttpOnly` cookie. TTL — 7 дней, продление/rotation после 1 дня активности. Cookie: `SameSite=Lax`, `Path=/`, `Secure` в production. Cookie cache выключен, поэтому logout и удаление строки сессии инвалидируют доступ сразу. `BETTER_AUTH_SECRETS` можно использовать для неразрушающей ротации ключей.

Better Auth проверяет OAuth `state`, origin и callback URL по allowlist `trustedOrigins`; CSRF/open-redirect проверки не отключаются. Custom JSON endpoints дополнительно требуют same-origin для мутаций. Спринт 16 поставил перед auth endpoints общий Redis limiter со строгим process-local fallback; встроенный limiter Better Auth сохранён как второй слой.

## Альтернативы

- Auth.js v5 не выбран: на момент решения npm stable остаётся v4, а v5 публикуется как beta.
- Собственные password/magic-link токены не выбраны: password hashing и credential lifecycle делегированы Better Auth. Email delivery для verification/reset остаётся отдельным production-блокером.
- JWT-only сессии не выбраны: отзыв logout/delete не должен ждать истечения JWT.

## Последствия

Email/password требует PostgreSQL и auth secret; Google дополнительно требует OAuth app. Без базовой конфигурации handler отвечает 503, UI показывает понятное сообщение, но поиск остаётся гостевым. Удаление пользователя каскадно удаляет identity, password hash, provider accounts, preferences и сессии, а поиски анонимизируются и остаются до общего retention срока.
