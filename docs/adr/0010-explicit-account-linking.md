# ADR 0010: явное связывание способов входа

## Решение

Weekend Compass отключает implicit linking (`disableImplicitLinking: true`). Google подключается только из свежей аутентифицированной сессии. Email Google должен быть подтверждён провайдером и совпадать с подтверждённым email аккаунта; `allowDifferentEmails` остаётся `false`, trusted linking не используется.

Клиент получает только безопасный account record id, provider name и дату подключения. Provider subject и OAuth tokens не выводятся. Отключение принимает account record id, повторно проверяет владельца на сервере и передаёт найденную provider-пару штатному Better Auth API. Последний способ входа нельзя отключить ни в UI, ни прямым запросом.

`updateUserInfoOnLink: false`: подключение Google не перезаписывает выбранное пользователем имя. Google-only пользователь устанавливает первый пароль только через server-only `setPassword` после fresh reauthentication.

## Последствия

Пользователь сначала входит существующим способом, затем явно подключает Google. Это добавляет шаг, зато исключает автоматическое слияние по неподтверждённому или отличающемуся email. Ручное объединение owner ids не является support-операцией.
