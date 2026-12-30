# Architecture Decision Records

Принятые решения: [0001 — границы провайдеров](0001-provider-boundaries.md), [0002 — прозрачный ranking](0002-transparent-ranking-v1.md), [0003 — fallback маршрутов](0003-osrm-routing-fallback.md), [0004 — статусы достопримечательностей](0004-attractions-domain-status.md), [0005 — состояние клиентского поиска](0005-client-search-state.md), 0006 — MapLibre/OpenFreeMap (файл отсутствует), [0007 — Drizzle/PostgreSQL](0007-drizzle-postgresql.md), [0008 — Better Auth](0008-better-auth-database-sessions.md), [0009 — OpenTelemetry](0009-opentelemetry-grafana-cloud.md), [0010 — привязка аккаунтов](0010-explicit-account-linking.md).

Пилот: [0011 — эволюция приложения](0011-evolutionary-architecture.md), [0012 — каталог](0012-versioned-catalog.md), [0013 — поиск](0013-catalog-only-pilot.md), [0014 — приглашения](0014-invitation-access.md), [0015 — хранение каталога](0015-catalog-snapshot.md).

ADR фиксирует одно значимое архитектурное решение. Имя файла: `NNNN-короткое-название.md`, например `0001-provider-boundaries.md`.

Скопируйте шаблон ниже в новый файл. Принятое решение не переписывается задним числом: при изменении создаётся новый ADR, который заменяет предыдущий.

```markdown
# ADR NNNN: Название решения

- Статус: proposed | accepted | deprecated | superseded
- Дата: YYYY-MM-DD
- Авторы:
- Заменяет:
- Заменено:

## Контекст

Какая проблема и ограничения требуют решения?

## Рассмотренные варианты

1. Вариант A — преимущества и недостатки.
2. Вариант B — преимущества и недостатки.

## Решение

Что выбрано и почему?

## Последствия

Положительные, отрицательные и нейтральные последствия.

## Проверка

Как убедиться, что решение работает и остаётся актуальным?
```
