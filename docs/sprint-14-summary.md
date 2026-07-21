# Итоги Спринта 14

Добавлены синхронизированные с аккаунтом избранные направления и история поисков. Миграция `0002_petite_tomas.sql` создаёт `favorite_destinations`, сохраняет versioned request/result snapshots и расширяет allowlist аналитики событиями `favorite_saved`, `favorite_removed`, `search_repeated`.

## API и ownership

- `GET/POST/DELETE /api/favorites` — список, идемпотентное добавление и удаление.
- `GET/DELETE /api/history` — cursor pagination и подтверждаемая полная очистка.
- `DELETE /api/history/:searchId` — удаление одной записи.
- `GET /api/history/:searchId/repeat` — совместимый шаблон нового запроса.

Owner ID всегда берётся из проверенной DB-сессии. Избранное создаётся только из результата собственного поиска; уникальный индекс `(user_id, destination_id)` исключает дубли. Чужая и отсутствующая запись дают одинаковый `404`.

## Исторические данные и повтор

Карточки явно называют сохранённые score/forecast историческими, показывают время снимка и предупреждают об устаревании. `request_schema_version=1` позволяет безопасно отклонить неизвестный snapshot. Прошлые даты при повторе заменяются ближайшими выходными, выдаются новые идентификаторы, а UI вызывает текущий `POST /api/search`; старый результат не становится новым.

История ограничена 90-дневным retention по умолчанию, API отдаёт не более 50 записей за страницу. Стабильная идентичность направления — provider/candidate ID (до 120 символов), а не локализованное имя. При смене provider namespace ID должен оставаться версионированным или мигрироваться.

## Проверки

Unit/API tests покрывают guest restrictions, session ownership, идемпотентную семантику, pagination/clear, stale label и совместимость repeat. PostgreSQL integration suite дополнен cross-user, unique favorite, pagination, partial/full deletion и repeat; он запускается при `DATABASE_TEST_URL`.
