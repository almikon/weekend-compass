# Auth incident and email delivery

Проверить OAuth callback/domain, Better Auth secret version и PostgreSQL. Не логировать cookie/code. Гостевой поиск оставить доступным. После исправления проверить новую/существующую session и ownership favorites/history.

Если verification/reset письмо не пришло: проверить `AUTH_EMAIL_ENABLED`, наличие sender/key без вывода значений, подтверждение домена, Resend dashboard по безопасному provider request id и метрику `auth_email_rejected`. Пользователь повторяет отправку штатной кнопкой после cooldown. Support не создаёт токены вручную и не просит пароль.

При outage отключить новые регистрации, не отключая проверку уже выданных токенов, Google sign-in и guest search. После восстановления повторную доставку запускает пользователь; verification records вручную не удалять.

При подозрении на захват владелец использует «Выйти на остальных устройствах», затем меняет пароль с включённым отзывом других сессий. Оператор может инвалидировать server sessions штатным Better Auth механизмом, но не читает session tokens, password hashes или provider tokens. Export/delete требуют свежую reauthentication; код `REAUTH_REQUIRED` не обходить вручную.

Если Google уже связан с другим аккаунтом, support объясняет вход существующим способом и явное подключение из account center. Owner ids вручную не объединять. Для любого слияния нужна отдельная процедура с подтверждением обеих identity и audit trail. Последний login method не отключать обходом БД.

При потере TOTP/passkey сначала использовать одноразовый recovery code или штатный password reset через подтверждённый email. Support не просит secret/code/credential и не отключает 2FA по одному письму. После восстановления пользователь регенерирует recovery codes и отзывает подозрительные сеансы. Account lockout не обходить ручным изменением счётчика без incident review.
