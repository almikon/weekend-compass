# Provider compliance review

Проверено 2026-07-22 по официальным страницам; повторить перед beta и ежеквартально.

- Open‑Meteo: free endpoint только non-commercial, 600/min, 5k/hour, 10k/day и 300k/month, без SLA; data CC BY 4.0 требует link рядом с отображением. Для commercial нужен paid customer endpoint. Coordinates могут быть в provider logs до 90 дней. https://open-meteo.com/en/terms и /license.
- OpenStreetMap/Overpass: ODbL, видимое `© OpenStreetMap contributors` и licence link. Public/community infrastructure best-effort; не bulk download. https://www.openstreetmap.org/copyright. Overpass quota/SLA нужно согласовать/self-host до scale.
- OpenFreeMap: commercial use разрешён, attribution `OpenFreeMap © OpenMapTiles Data from OpenStreetMap` автоматически добавляется MapLibre; no SLA, service may stop; Cloudflare processes requests. https://openfreemap.org/ и /tos/.
- OSRM: engine BSD; public demo не production SLA/contract. Для beta выбрать self-hosted/contracted endpoint и отдельно проверить tiles/data attribution. https://project-osrm.org/.
- OpenTripMap: API key, тариф/quota и storage terms должны быть подтверждены в выбранном account до включения; при отсутствии ключа продукт честно показывает fallback. https://opentripmap.io/.
- GitHub OAuth: requested identity data governed by GitHub privacy/terms; минимальные scopes, отдельные apps per environment. https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement.
- Grafana/hosting/PostgreSQL/Redis providers: DPA, subprocessor list, region, retention and breach channel не выбраны и являются go-live blocker.
