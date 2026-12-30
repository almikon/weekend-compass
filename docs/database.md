# PostgreSQL: эксплуатация и данные

> Спринт 13 добавляет миграцией `0001_clever_ricochet.sql` таблицы `users`, `auth_accounts`, `auth_sessions`, `auth_verifications` и `user_preferences`. `searches.user_id` ссылается на `users.id` с `ON DELETE SET NULL`: удаление аккаунта анонимизирует retained search, а identity/session/profile удаляются каскадно. Подробности — в `docs/authentication.md`.

## Локальный запуск и миграции

1. Скопировать значения PostgreSQL из `.env.example` в `.env.local`.
2. Запустить `docker compose up -d postgres` и дождаться healthy.
3. Применить `npm run db:migrate`.
4. Запустить `npm run test:integration` с `DATABASE_TEST_URL`.

Миграции идемпотентно отслеживаются таблицей Drizzle. На production они
запускаются отдельным release job до переключения приложения. Генерация новой
миграции: `npm run db:generate`; сгенерированный SQL обязателен к code review.

Troubleshooting: `docker compose ps`, `docker compose logs postgres`; проверить,
что порт 5432 свободен, URL percent-encode-ит пароль, а test URL оканчивается на
`_test`. Integration suite намеренно очищает `public` только в такой test-БД.

## Схема и privacy

- `searches`: owner (`anonymousSessionId`, nullable future `userId`), статус,
  timestamps, activity и диапазоны радиуса/длины поездки.
- `search_results`: упорядоченные нормализованные рекомендации, score, диапазон
  расстояния и признаки доступности.
- `search_actions`: выбор направления и открытия карточки/маршрута.
- `recommendation_feedback`: максимум один отзыв на поиск.
- `analytics_events`: плоские allowlisted технические измерения версии 2.

Для гостевых поисков точные координаты, origin text, даты поездки, погодный ответ,
route geometry и полные request/response не хранятся. Для вошедшего пользователя
`searches.request_snapshot` версии 1 хранит параметры для явного повтора, а
`search_results.snapshot` — исторический снимок карточки. Секреты, OAuth tokens,
provider DTO, URL и IP/User-Agent в этих snapshots не входят.
Удаление `searches` каскадно и явно удаляет результаты, события, действия и feedback.

`favorite_destinations` принадлежит пользователю, имеет уникальность
`(user_id, destination_id)` и независимый JSON snapshot. `destination_id` —
стабильный provider/candidate ID; имя не участвует в идентичности.

## Retention cleanup

При записи `expires_at` вычисляется из `DATA_RETENTION_DAYS` (90 по умолчанию).
`npm run db:cleanup -- --dry-run` сообщает число истёкших поисков без изменений.
`npm run db:cleanup -- --batch-size=500` удаляет одну ограниченную порцию. Job
следует запускать повторно до `deleted=0`; индекс `(expires_at, search_id)` не
допускает полного сканирования. Размер порции — от 1 до 10 000.
Команда выводит момент проверки `cutoff`. Изменение `DATA_RETENTION_DAYS`
влияет только на новые записи и записи, для которых срок пересчитан при сохранении.
Флаг `--days` удалён: раньше он менял только строку отчёта. Неизвестный флаг
или опечатка в `--dry-run` теперь останавливает команду до подключения к БД.

## Backup/restore strategy

Production provider пока не выбран, поэтому backup не объявляется проверенным.
Требование к provider: ежедневный автоматический backup, PITR не менее retention,
шифрование и отдельный регион/аккаунт для копии. Ежеквартально:

1. Создать изолированную restore-БД из выбранной точки.
2. Применить отсутствующие миграции через `npm run db:migrate`.
3. Выполнить smoke queries по всем пяти таблицам и проверить FK/counts.
4. Запустить integration suite против restore-БД-клона с безопасной копией.
5. Зафиксировать RPO, RTO, время точки восстановления и удалить временную БД.

Для self-hosted fallback: `pg_dump --format=custom --no-owner "$DATABASE_URL"`
и `pg_restore --clean --if-exists --no-owner --dbname "$RESTORE_DATABASE_URL" backup.dump`.
Эти команды становятся процедурой только после реального restore-test.
