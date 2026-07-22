# Rate-limit incident

Разделить abuse и общий всплеск rejects. Проверить trusted proxy и Redis. Не добавлять IP/user ID в metrics. При false positive корректировать лимит отдельным review; limiter полностью не отключать.
