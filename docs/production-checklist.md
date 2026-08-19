# Production go/no-go checklist

Owner role: **weekend-compass-oncall**. Evidence refreshed: 2026-08-19.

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
- [x] Auth/email aggregate dashboard, alerts, component readiness and privacy redaction contracts versioned.
- [x] Export schema v2 and isolated-database deletion drill command implemented.
- [x] `npm audit` reports 0 known vulnerabilities on 2026-08-19 after patched transitive overrides.
- [ ] Attach dated real Resend delivery, Google sign-in/callback, passkey/TOTP and session-revoke evidence — blocker.
- [ ] Run `npm run account:deletion-drill` against a disposable `*_test` database and attach output — blocker.
- [ ] Run auth burst/Redis-email-Google-DB failure scenarios and attach guest-search availability evidence — blocker.

Go only when every unchecked item has named owner, dated evidence and approval. Status communication URL and on-call channel must be published before beta.
