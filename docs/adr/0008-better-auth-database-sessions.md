# ADR 0008: Better Auth и серверные сессии

- Статус: принято
- Дата: 2026-07-21

## Контекст

Приложению нужна необязательная авторизация в Next.js 16: гостевой поиск не должен зависеть от auth-провайдера, а профиль, экспорт и удаление данных требуют немедленно отзываемых серверных сессий. Собственные пароли и криптография исключены.

## Решение

Используем Better Auth 1.6 с официальным Next.js handler и Drizzle adapter. Единственный provider первого релиза — GitHub OAuth. Он не требует локального пароля; запрашиваются только `read:user` и `user:email`. В БД хранятся минимальные identity-поля, provider account и сессия. IP и User-Agent намеренно отключены/обнуляются.

Сессия opaque, хранится в PostgreSQL и связывается с подписанной `HttpOnly` cookie. TTL — 7 дней, продление/rotation после 1 дня активности. Cookie: `SameSite=Lax`, `Path=/`, `Secure` в production. Cookie cache выключен, поэтому logout и удаление строки сессии инвалидируют доступ сразу. `BETTER_AUTH_SECRETS` можно использовать для неразрушающей ротации ключей.

Better Auth проверяет OAuth `state`, origin и callback URL по allowlist `trustedOrigins`; CSRF/open-redirect проверки не отключаются. Custom JSON endpoints дополнительно требуют same-origin для мутаций. Спринт 16 поставил перед auth endpoints общий Redis limiter со строгим process-local fallback; встроенный limiter Better Auth сохранён как второй слой.

## Альтернативы

- Auth.js v5 не выбран: на момент решения npm stable остаётся v4, а v5 публикуется как beta.
- Собственные password/magic-link токены не выбраны из-за криптографического и операционного риска доставки email.
- JWT-only сессии не выбраны: отзыв logout/delete не должен ждать истечения JWT.

## Последствия

Авторизация требует PostgreSQL, OAuth app и секрет. Без них handler отвечает 503, UI показывает понятное сообщение, но поиск остаётся гостевым. Удаление пользователя каскадно удаляет identity, preferences и сессии, а поиски анонимизируются и остаются до общего retention срока.
