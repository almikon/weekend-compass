# ADR 0009: OpenTelemetry OTLP и Grafana Cloud

Статус: принято. Для OCI long-running target выбран vendor-neutral OpenTelemetry SDK с OTLP/HTTP и Grafana Cloud (Tempo/Mimir/Loki) как managed backend. Один protocol покрывает traces/metrics и допускает смену backend без повторной инструментации. Error spans и structured exceptions попадают в ту же платформу.

Telemetry содержит только technical attributes. Точные координаты, email, cookies, tokens, raw payload и provider URL запрещены. Retention и регион выбираются владельцем согласно юрисдикции; до production нужно подтвердить тариф, retention и DPA в актуальном аккаунте.
