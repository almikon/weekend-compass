# Backup and restore

Production requirement: managed PostgreSQL daily encrypted snapshot, PITR where available, 30 daily + 12 monthly copies, separate backup-admin role/MFA, off-site or separate failure domain, success/failure alert. Critical config lives in protected secret manager with audited versioning; secrets are never placed in DB dump.

`npm run backup:drill` creates a custom-format dump, restores with clean/if-exists only into a URL ending `_restore_test`, verifies public tables and deletes the local temporary dump. Monthly protected workflow runs it and emits only count/duration evidence, never a dump artifact.

Restore report 2026-07-22: **not executed** — this workstation has no Docker/pg tools and no isolated restore credentials. Therefore measured RPO/RTO are not claimed and public beta is blocked. Target RPO ≤24h (≤15m with PITR), target RTO ≤4h. Owner must run workflow, attach its JSON outcome/timestamp to change record, then test migrations, user ownership, login/export/delete and search smoke.

Deletion ageing: cascade is immediate in primary DB; encrypted snapshots expire after 30 daily/12 monthly retention and are not selectively restored to re-create a deleted account. Disaster restore must replay the deletion ledger/change stream before serving traffic where provider supports it. Monthly restore evidence also runs the isolated deletion drill and proves accounts, sessions, password accounts, passkeys, TOTP, preferences and favorites are gone while retained searches are anonymous.
