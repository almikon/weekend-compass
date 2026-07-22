# PostgreSQL incident

Проверить readiness, pool errors и storage. Гостевой поиск должен продолжить работу; auth/history могут деградировать. Остановить migrations/backfills. Failover только на проверенную replica; восстановление — snapshot в новый instance и integrity smoke. Не публиковать dumps.
