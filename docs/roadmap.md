# От поиска направлений к программе дня

**31.12.2026 · Этап 1 выпущен. Начат этап 2 — персонализация.** В [мастере поездки](https://87.199.202.140/trip) гость по приглашению может спланировать день для одного взрослого с одним посещением. Два пути в [макете](wizard-design.md) согласованы. Дополнительные места и аудит каталога готовы в репозитории. Закрытый пилот ещё не начался.

[Что работает на сервере](current-state.md) · [Целевой сценарий](product-vision.md) · [Каталог](catalog-guide.md) · [Условия пилота](pilot-plan.md) · [Открытые задачи](https://github.com/almikon/weekend-compass/issues?q=is%3Aissue+is%3Aopen)

## Что делать сейчас

1. Проверить текущий сайт на телефоне с владельцем [#27](https://github.com/almikon/weekend-compass/issues/27). Учесть новые замечания при переносе [макета #28](https://github.com/almikon/weekend-compass/issues/28) в приложение.
2. Реализовать состав компании #29 и интересы #30. После #29 проверить планирование нескольких остановок #32 на [трёх контрольных программах](catalog-guide.md#две-остановки-03012027).
3. Закрыть два эксплуатационных риска: [#4](https://github.com/almikon/weekend-compass/issues/4) и [#5](https://github.com/almikon/weekend-compass/issues/5). Оба блокируют набор участников. Разработку и проверку новых функций можно вести локально на тестовых данных.

## Этапы и условия завершения

Статус конкретной задачи и результаты проверки ведём в её GitHub Issue. В дорожной карте отмечаем завершение этапа после демонстрации на телефоне или воспроизводимой технической проверки. Номера этапов независимы от исторических спринтов 1–21.

| Этап | Что проверяем перед переходом дальше |
|---|---|
| 0. Ревизия проведена, два риска открыты | Инструкции, словарь, аудит и исправления вошли в `main`. Остались изоляция стенда и проверка отката [#4](https://github.com/almikon/weekend-compass/issues/4), восстановление PostgreSQL [#5](https://github.com/almikon/weekend-compass/issues/5). См. [реестр рисков](technical-debt.md). |
| 1. Первая поездка — выпущена | [Импорт #6](https://github.com/almikon/weekend-compass/issues/6), [три направления #7](https://github.com/almikon/weekend-compass/issues/7), [мастер #8](https://github.com/almikon/weekend-compass/issues/8) и [российский формат даты, времени и подпись расходов #24](https://github.com/almikon/weekend-compass/issues/24). Проверены расписание, карта, расходы, возврат домой и пустая выдача. |
| 2. Персонализация — в работе | На телефоне сравнить поездки одного взрослого, семьи с детьми и компании с питомцем. Проверить несколько остановок, бюджет, темп, дождь и пределы допустимых отклонений. Задачи ниже. |
| 3. Расширение каталога | [Отчёт о качестве #37](https://github.com/almikon/weekend-compass/issues/37) выявляет устаревшие цены, расписания и пробелы в лицензиях. [30 направлений, всего 150–300 мест #38](https://github.com/almikon/weekend-compass/issues/38). Повторный импорт сохраняет идентификаторы. |
| 4. В дороге | На телефоне работают [навигация #39](https://github.com/almikon/weekend-compass/issues/39), [PDF #40](https://github.com/almikon/weekend-compass/issues/40) и [просмотр без сети #41](https://github.com/almikon/weekend-compass/issues/41). Для [публикации #42](https://github.com/almikon/weekend-compass/issues/42) проверены отзыв, истечение срока и отсутствие домашней точки. |
| 5. Подготовка к пилоту | На отдельном стенде проверены [приглашения и доступ #43](https://github.com/almikon/weekend-compass/issues/43). Готовы [опрос #44](https://github.com/almikon/weekend-compass/issues/44) и [аналитика с согласия #45](https://github.com/almikon/weekend-compass/issues/45). После проверки восстановления, отката и сценариев получено [решение владельца о запуске #46](https://github.com/almikon/weekend-compass/issues/46). |
| 6. Закрытый пилот | [15–20 автомобилистов из Москвы, четыре недели #47](https://github.com/almikon/weekend-compass/issues/47). По ответам участников сопоставить выбор направления с реальными поездками и [определить приоритеты следующей версии #48](https://github.com/almikon/weekend-compass/issues/48). |

## Этап 2: порядок разработки

| Задача | Результат | После |
|---|---|---|
| [#28 Мастер](https://github.com/almikon/weekend-compass/issues/28) | [Макет](wizard-design.md) согласован, быстрый и подробный пути проверены на 320 px. | Замечания #24; #27 продолжается |
| [#29 Состав компании](https://github.com/almikon/weekend-compass/issues/29) | Учитываем взрослых, детей, старших родственников и питомцев. Согласуем границу возраста для трёхлетних. | #28 |
| [#30 Интересы](https://github.com/almikon/weekend-compass/issues/30) | Можно выбрать несколько интересов или «Не важно». | #28 |
| [#31 Первые три направления](https://github.com/almikon/weekend-compass/issues/31) | Готово в Git: в каждом направлении есть две остановки для проверки 03.01.2027. | #7 |
| [#32 Программа дня](https://github.com/almikon/weekend-compass/issues/32) | Учтены переезды, часы работы, сеансы, обед, переходы и возвращение. | #29, #31 |
| [#33 Расходы всей компании](https://github.com/almikon/weekend-compass/issues/33) | Общие расходы считаем один раз, билеты по возрастам. Неизвестные цены отмечаем отдельно. | #29, #32 |
| [#34 Темп](https://github.com/almikon/weekend-compass/issues/34) | Спокойный, умеренный и насыщенный режимы меняют число остановок в пределах доступного времени. | #32 |
| [#35 Сравнение направлений](https://github.com/almikon/weekend-compass/issues/35) | Отдельно показываем превышение времени в пути или бюджета до 15% по каждому параметру. Возраст, запреты, расписание и срок возвращения обязательны всегда. | #30, #33, #34 |
| [#36 Погода](https://github.com/almikon/weekend-compass/issues/36) | Учитываем дождь по часам, предлагаем выполнимую замену или предупреждаем, что её нет. | #35 |

## Сопровождение

[Обновление плана после этапа 1 #26](https://github.com/almikon/weekend-compass/issues/26) · [Предупреждения Next.js #49](https://github.com/almikon/weekend-compass/issues/49) · [Независимое ревью при расширении команды #50](https://github.com/almikon/weekend-compass/issues/50).

Архитектурные решения: [эволюция приложения](adr/0011-evolutionary-architecture.md), [версия каталога](adr/0012-versioned-catalog.md), [границы поиска](adr/0013-catalog-only-pilot.md), [доступ](adr/0014-invitation-access.md), [снимок каталога](adr/0015-catalog-snapshot.md).
