# Passkeys и TOTP 2FA

## Конфигурация

Plugins и таблицы остаются развёрнутыми всегда, чтобы rollback не ломал существующие credentials. `AUTH_PASSKEY_ENABLED` и `AUTH_2FA_ENABLED` управляют только созданием новых факторов. Production обязан задать точные `AUTH_PASSKEY_RP_ID` и `AUTH_PASSKEY_ORIGIN`; preview не использует production RP ID.

Passkey использует официальный `@better-auth/passkey` той же версии, что Better Auth. WebAuthn challenge/attestation/signature не реализуются приложением. TOTP, account-level lockout (10 попыток/15 минут), зашифрованное хранение recovery codes и их одноразовое потребление выполняет официальный two-factor plugin.

## Политика

- passkey дополняет recovery email и не удаляет его;
- добавление, переименование и удаление passkey требуют fresh session;
- 2FA opt-in и включается только после первого успешного TOTP;
- credential account вводит текущий пароль; passwordless account использует fresh Google/passkey reauthentication, поддержанную `allowPasswordless` текущей версии plugin;
- recovery codes показываются один раз, не отправляются по email, не входят в export/analytics/logs и при регенерации полностью заменяются;
- базовая политика Better Auth применяет challenge к credential sign-in. Google/passkey не получают дополнительный TOTP challenge: они уже являются отдельными сильными факторами. Изменение этой продуктовой политики потребует отдельного server hook и E2E.

## Совместимость

Базовая кнопка WebAuthn проверяется на актуальных Chromium, Firefox и Safari; conditional UI пока не включён. Unsupported/cancel/not-allowed оставляют доступными Google и email/password. На staging обязательны virtual-authenticator registration/login и smoke на реальном устройстве для точного RP ID/origin.

## Recovery runbook

Пользователь использует recovery code либо подтверждённый recovery email/password reset. Support не запрашивает TOTP secret, passkey credential, recovery code или password hash и не выключает 2FA только по письму. При потере всех факторов identity recovery является отдельной audited процедурой; owner id вручную не заменяется.
