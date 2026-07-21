# Итоги Спринта 12

Выбран Drizzle ORM (`ADR 0007`). Начальная SQL-миграция создаёт PostgreSQL enum,
пять нормализованных таблиц, foreign keys с явным cascade, уникальные event/search
ключи, check-ограничения и индексы истории/retention.

Событийный контракт Спринта 11 эволюционировал до версии 2 с `eventId`.
PostgreSQL primary key обеспечивает идемпотентность повторной доставки. Поиск и
analytics используют repository/sink-порты; вторичная запись назначается через
Next.js `after`, а ошибки логируются и не меняют HTTP-ответ.

Локальная среда описана в `compose.yaml`; миграции — `npm run db:migrate`, real
PostgreSQL tests — `npm run test:integration`, dry-run cleanup —
`npm run db:cleanup -- --dry-run`. Retention по умолчанию 90 дней, удаление
порционное и каскадное. Backup/restore runbook зафиксирован без ложного заявления
о проверенном restore до выбора production provider.

Основные проверки `lint`, `typecheck`, unit tests и build выполняются локально.
Integration suite создана для настоящего PostgreSQL и проверяет чистую миграцию,
поиск/результаты, route/feedback, идемпотентность, rollback и cleanup; её запуск
требует Docker или внешний `DATABASE_TEST_URL`.
