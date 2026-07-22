# Итоги Спринта 17

Добавлена воспроизводимая тестовая пирамида: раздельные unit/integration/E2E/a11y команды, Playwright projects для desktop, 320×568 и современного mobile viewport, axe gate и синтетические versioned provider fixtures.

Матрица закрытых рисков:

| Риск | Уровень |
| --- | --- |
| Ranking, normalization, cache/security/analytics boundaries | Vitest unit |
| Repository и Redis protocol/TTL/atomic behavior | Integration с выделенными test instances |
| Search success, empty и degraded маркировка | Browser E2E |
| Keyboard combobox, route action, mobile overflow | Browser E2E |
| Serious/critical accessibility regressions | axe + ручной screen-reader smoke |

Production endpoints не вызываются. Известное исключение — WebGL/тайлы и настоящий OAuth проверяются ручным smoke, потому что их стабильная автоматизация потребовала бы production-подобной инфраструктуры. Базовый Vitest-набор на старте спринта: 140 passed, 11 skipped; фактическое время зависит от машины, быстрый набор занимал около 3 секунд.
