# Итоги Спринта 18

Добавлены PR CI с quality/integration/browser/a11y/dependency-review jobs, PostgreSQL/Redis services, короткоживущая диагностика, concurrency/timeouts/minimal permissions. Standalone OCI image имеет SBOM/provenance. Push main автоматически продвигает один immutable image в staging; production требует protected-environment approval.

Environment secrets изолированы и недоступны PR. `env:check` проверяет наличие/формат без вывода значений, `smoke` проверяет health contract. Миграции отделены от deploy и используют expand/contract; rollback приложения использует предыдущий digest, миграции — roll-forward/restore.

Фактический внешний deploy невозможен до настройки environment variables, webhook и protection rules владельцем репозитория; репозиторная часть и локальная сборка проверяются в этом спринте.
