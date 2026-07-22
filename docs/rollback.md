# Rollback runbook

1. Остановить продвижение и зафиксировать failed SHA/время.
2. Выбрать предыдущий проверенный immutable GHCR tag/digest.
3. Повторно вызвать environment deployment webhook с этим image; не пересобирать старый commit.
4. Запустить `SMOKE_BASE_URL=https://... npm run smoke`, затем проверить search/auth и error rate.
5. Совместимую миграцию не откатывать. Выпустить roll-forward migration; при повреждении данных восстановить provider snapshot в новый instance и переключить connection после проверки.

Квартальный drill: развернуть предыдущий digest в staging, пройти smoke, измерить recovery time и записать результат. Secrets не копируются в отчёт, DB dumps не публикуются как Actions artifacts.
