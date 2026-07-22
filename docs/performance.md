# Производительность и SLO

Beta workload: 50 concurrent users, 120 searches/min peak, 70/30 cache hit/miss, 80% guest/15% auth/5% history, radius usually 150 км (max 350), 2 dates. SLO за rolling 28 days: search success ≥99%; p50 ≤2.5s, p95 ≤6s, p99 ≤10s; hard timeout 25s. External budget на miss: ≤1 Overpass + 28 weather + 8 routing + 8 places; на hit — 0 для соответствующего cache layer.

Browser budgets: LCP ≤2.5s p75, INP ≤200ms, CLS ≤0.1; initial first-party JS ≤220 KiB gzip, optional map chunk ≤1.2 MiB gzip и только после click. Runtime memory target ≤512 MiB, soak growth after warm-up ≤10%/hour; DB pool ≤10/process.

Trace analysis ранжирует bottlenecks: weather fan-out — основной latency multiplier; routing/places — второй, но уже после shortlist; map chunk — главный client payload и уже lazy; DB persistence не блокирует response. Подтверждённый инвариант закреплён тестом: даже 100 candidates дают 28/8/8 вызовов. Микросервисы не нужны. Background job рассматривается при p95 >6s два окна при здоровых providers; отдельный backend — при >3 app replicas с pool pressure; queue — когда синхронный provider work систематически превышает 10s.
