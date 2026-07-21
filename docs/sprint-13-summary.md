# Итоги Спринта 13

Добавлена необязательная GitHub OAuth-авторизация на Better Auth с PostgreSQL-сессиями. Гостевой поиск не требует auth-конфигурации. Профиль сохраняет транспорт, предел времени/расстояния, типы отдыха и погодные настройки; расстояние, первый тип отдыха и погода автоматически применяются к форме, но остаются изменяемыми для отдельного поиска.

Добавлены `users`, `auth_accounts`, `auth_sessions`, `auth_verifications`, `user_preferences` и ownership FK `searches.user_id` миграцией `0001_clever_ricochet.sql`. Приватные endpoints проверяют сессию на сервере и получают owner ID только из неё.

Реализованы JSON-экспорт и подтверждаемое удаление. Удаление инвалидирует все сессии, удаляет identity/preferences и анонимизирует retained searches. Покрыты отказ без сессии, owner binding, export, deletion/cascade и cross-user isolation; существующие тесты сохраняют гостевой сценарий.

Подробности: `docs/authentication.md`, ADR 0008.
