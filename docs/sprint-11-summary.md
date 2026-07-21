# Sprint 11 summary

## Funnel

`search_started -> search_completed | search_empty | search_failed -> destination_selected -> destination_opened -> route_opened -> recommendation_feedback_submitted`

A cryptographically random `searchId` is generated in the browser for every
valid submission, validated by the server, returned in `SearchResponse`, and
used by all later result actions. Diagnostic `requestId` remains separate.

## Delivery

- Strict versioned event unions and a strict 8 KiB client ingestion endpoint.
- Sink port, no-op sink, bounded 24-hour in-memory sink and fail-open dispatch.
- Server search duration, candidate/provider/fallback and availability measures.
- Destination selection/opening, route opening, and one-shot fixed-reason feedback.
- Reproducible aggregate endpoint at `GET /api/analytics/summary`.
- Tests for contracts, minimization, bounds, sink failure, search correlation,
  endpoint rejection and primary metric computation.

## Privacy compromises

The MVP deliberately uses no cookie, fingerprint, exact coordinates, location
text, trip dates, network identifiers or raw provider data. In-memory retention
is privacy-friendly but operationally incomplete: restarts lose data and
multiple instances do not share aggregates. The sink boundary became the
PostgreSQL adapter in Sprint 12; memory remains a no-database fallback.
Production consent still requires legal approval.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run build`.
