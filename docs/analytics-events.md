# Product analytics event contract

All events use schema version `2` and are runtime-validated by strict Zod
schemas in `lib/analytics-events.ts`. Unknown event names, extra fields and nested
payloads are rejected. Client requests are limited to 8 KiB.

## Common fields

| Field | Purpose | Retention |
| --- | --- | --- |
| `eventId` | Random delivery identity; PostgreSQL primary key makes retries idempotent | 90 days by default |
| `eventName` | Fixed funnel event name | 24 hours |
| `schemaVersion` | Contract migration boundary; currently `2` | 90 days by default |
| `occurredAt` | UTC event time | 24 hours |
| `anonymousSessionId` | Random tab-session correlation ID in `sessionStorage`; no cookie | 24 hours |
| `searchId` | Random ID for one search attempt and its later UI actions | 24 hours |
| `requestId` | Optional server-only HTTP diagnostic correlation | 24 hours |

The implementation never collects exact coordinates, location text, IP,
User-Agent, trip dates, cookies, credentials, provider URLs or API keys. Radius
and trip duration are represented only as `radiusBand` and `tripLengthBand`.

## Events and allowed context

| Event | Additional fields |
| --- | --- |
| `search_started` | `radiusBand`, `tripLengthBand` |
| `search_completed`, `search_empty` | `durationMs`, found/displayed counts, provider success/failure counts, fallback count/kind, routing/places/weather availability |
| `search_failed` | `durationMs`, fixed `failureStage` |
| `destination_opened`, `destination_selected`, `route_opened` | opaque `destinationId` |
| `recommendation_feedback_submitted` | helpful/not-helpful and optional fixed reason |
| `favorite_saved`, `favorite_removed` | opaque `destinationId` |
| `search_repeated` | fresh search ID; no saved forecast or query details |

No cost field is emitted because the current free/public providers do not offer
a justified per-request price model.

## Storage, controls and privacy decisions

With `DATABASE_URL`, the sink writes the flat allowlisted fields to PostgreSQL.
Every event has a random `eventId`; duplicate delivery is ignored atomically.
Without a database the fallback remains a process-local rolling buffer capped at
5,000 events and 24 hours. The domain depends only on the `AnalyticsSink` port;
sink and database errors are caught and never alter search responses.

No analytics cookie is used. A random tab-scoped ID in `sessionStorage` is
sufficient, reducing consent surface; legal review is still required before a
public launch. Browser DNT and the local opt-out key
`weekend-compass.analytics=off` suppress client events. `ANALYTICS_ENABLED=false`
disables the server sink. Development/test need explicit opt-in and preview
deployments are excluded.

## Metrics

`GET /api/analytics/summary` aggregates PostgreSQL when configured and otherwise
calls the pure `calculateAnalyticsMetrics(events)` function. The primary metric is:

`distinct completed searchId values with route_opened / distinct search_completed searchId values`

The same response includes started/completed counts, empty/error/fallback rates,
and lower-median p50 search duration.
