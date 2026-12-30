# Backup and restore

Production requirement: managed PostgreSQL daily encrypted snapshot, PITR where available, 30 daily + 12 monthly copies, separate backup-admin role/MFA, off-site or separate failure domain, success/failure alert. Critical config lives in protected secret manager with audited versioning; secrets are never placed in DB dump.

`npm run backup:drill` creates a custom-format dump, restores with clean/if-exists, verifies public tables and deletes the local temporary dump. Set `BACKUP_SOURCE_DATABASE_URL` and `RESTORE_TEST_DATABASE_URL` in the protected environment. The disposable target must have a distinct database name using letters, digits and underscores ending in `_restore_test` (e.g. `wc_restore_test`); no `dbname` query override. Use a dedicated role restricted to the target and separately verify isolation before running. The workflow never uploads the dump.

2026-12-29: reproduced the December failure during `tsx` transformation, before `pg_dump`. After the CLI fix a local PostgreSQL 16 drill restored 14 tables including a synthetic probe (marker 42 verified). This checks the script only. Managed snapshot restoration, environment credentials and actual RPO/RTO still require separate evidence.

Restore report 2026-07-22: **not executed** — this workstation has no Docker/pg tools and no isolated restore credentials. Therefore measured RPO/RTO are not claimed and public beta is blocked. Target RPO ≤24h (≤15m with PITR), target RTO ≤4h. Owner must run workflow, attach its JSON outcome/timestamp to change record, then test migrations, user ownership, login/export/delete and search smoke.

Deletion ageing: cascade is immediate in primary DB; encrypted snapshots expire after 30 daily/12 monthly retention and are not selectively restored to re-create a deleted account. Disaster restore must replay the deletion ledger/change stream before serving traffic where provider supports it. Run `npm run account:deletion-drill` separately on an isolated `*_test` database; the monthly workflow only runs `backup:drill`.
