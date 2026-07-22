# Bad deployment

Сопоставить рост ошибок с release SHA. Остановить promotion, выполнить `docs/rollback.md` на предыдущий immutable digest, затем health/search/auth smoke. Миграции не откатывать автоматически; использовать roll-forward.
