# ADR 0007: Drizzle ORM для PostgreSQL

- Статус: принято
- Дата: 2026-07-21

## Контекст

Next.js 16 работает на Node.js 20.9+, доменный код уже отделён портами, а
PostgreSQL должен поддерживать миграции, typed queries, pooler/serverless URL и
integration-тесты без привязки route-кода к ORM.

## Решение

Использовать Drizzle ORM с `pg`. Схема описана в TypeScript, SQL-миграции
генерируются Drizzle Kit и коммитятся. Один process-local `pg.Pool` переиспользуется
в development и long-running Node; production connection URL может указывать на
managed pooler. Repository-интерфейсы остаются ORM-независимыми.

## Почему не Prisma

Prisma также даёт typed queries и зрелые миграции, но добавляет отдельный
generated client/runtime и более тяжёлый deployment artifact. Для пяти таблиц и
явного SQL-ориентированного cleanup Drizzle проще и сохраняет прозрачность SQL.

## Последствия

- Миграционный SQL необходимо ревьюить и применять отдельным release-шагом.
- Размер pool должен согласовываться с лимитом provider/pooler.
- Integration suite требует настоящий PostgreSQL; unit suite не подменяет его.
- ORM находится только в `lib/storage` и не становится частью ranking/use case.
