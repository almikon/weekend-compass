# Production go/no-go checklist

Owner: **TBD — blocker**. Evidence date: 2026-07-22.

- [x] lint/typecheck/unit/build and E2E/a11y pipeline defined.
- [x] TLS/domain/security headers, environment validation, migration/rollback procedures defined.
- [x] rate limits, liveness/readiness, monitoring dashboard/alerts/runbooks implemented.
- [x] versioned legal pages, consent control, provider attribution and data inventory implemented.
- [ ] Legal review, operator identity, privacy/support contacts and target jurisdictions approved — blocker.
- [ ] Production/staging DB, Redis, OAuth, OTLP regions/secrets isolated and validated — blocker.
- [ ] Paid/contracted provider quotas and commercial rights approved — blocker.
- [ ] Managed encrypted backups/alerts enabled and restore drill passed with measured RPO/RTO — blocker.
- [ ] Branch/environment protection configured by repository admin — blocker.
- [ ] Final staging search/auth/export/delete/consent/withdrawal/attribution smoke and incident channel test — blocker.

Go only when every unchecked item has named owner, dated evidence and approval. Status communication URL and on-call channel must be published before beta.
