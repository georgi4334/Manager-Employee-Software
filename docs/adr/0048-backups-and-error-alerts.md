# ADR 0048 — Database backups and error alerts

Status: accepted (2026-12-30) · Builds on [ADR 0005](0005-deployment.md), [0011](0011-gdpr-export-erasure.md), [0017](0017-integrations.md), [0047](0047-module-boundaries.md)

## Context

ADR 0005 left two things open before real customer data: backups outside the database host, and a way to hear about errors
without reading logs. Constraints:

- Free tiers, hosting in the EU, a solo developer.
- The repository is **public**: nothing about customers may reach a workflow log or artifact, and GitHub does not let us
  choose the region of its runners.
- The free API sleeps when idle; only the hourly reminder hook wakes it (ADR 0017).
- The free database keeps a few hours of history. That helps after a wrong `DELETE`, not after a lost account.

Decided with the owner: backups go to **Cloudflare R2 with EU jurisdiction**, encrypted with a key only the owner holds, and
are deleted after 30 days. Alerts go through **Sentry in the EU region (Frankfurt)** and carry technical data only.

## Decisions

### 1. The API makes the backup, once a day

- `BackupSweep` (`modules/backup`) registers the sweep **job** `backups` (ADR 0017). The first sweep of a UTC day makes that
  day's backup, a failed one is tried again an hour later. No runner, no `pg_dump` binary, and the data goes from Frankfurt to
  the bucket and nowhere else.
- "Once a day" is the object's name, `intime-YYYY-MM-DD.jsonl.gz.age`: the job asks whether today's file exists and uploads
  with `If-None-Match: *`, so two instances cannot store it twice. Nothing is kept in the database.
  Outside production the name says so (`intime-development-…`), so a trial cannot take the day's place.
- **Off unless configured**: `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`,
  `BACKUP_S3_SECRET_ACCESS_KEY` and `BACKUP_AGE_RECIPIENT`, all or none (checked at startup; an R2 endpoint outside the EU
  jurisdiction is refused). In production a missing configuration is a warning in the log at every start.

### 2. What is in it

- Every table of the `public` schema, read from the **catalog**, so a new table is in the backup from its migration on. All
  rows come from one read-only `REPEATABLE READ` transaction: one consistent moment, no locks.
- It reads as `intime_system` (`BackupExport`, an explicit exception in the lint rule). Row Level Security would hide rows
  silently from a role without a policy, so the export **refuses** to run when a table is not fully readable.
- Left out on purpose (`LEFT_OUT_TABLES`): `session`, `refresh_token` and `auth_token`. Nobody should be signed in by a backup.
  After a restore everybody signs in again, and open invitations are sent again. Also `calendar_link`
  ([ADR 0054](0054-calendar-link.md)): an address somebody ended must not work again. People connect their calendar again.
- Format: one JSON value per line. A header (format version, time, release, tables with columns and types), then each table's
  name followed by its rows (`to_jsonb`, passed through as text so no number or time is rounded in JavaScript), then an end
  record with the row counts.

### 3. Encryption and storage

- Lines → gzip → [age](https://age-encryption.org) → a temporary file → R2. The server knows only the **public** key: whoever
  takes over the server or the bucket cannot read a backup. The private key exists only where the owner keeps it; **if it is
  lost, the backups are worthless**.
- Only the encrypted file touches the disk, and it is always removed. Its SHA-256 is part of the signed upload, so a damaged
  transfer is refused by the storage.
- The bucket deletes objects after 30 days (lifecycle rule) and refuses to delete or overwrite them earlier (bucket lock), so
  the access key on the server cannot destroy them.
- Any `age` program that supports post-quantum keys can open a file: `age -d -i key.txt FILE | gunzip` prints the lines.

### 4. Restore

- `backup:restore` rebuilds an **empty, migrated** database from a file, as the table owner. In one transaction it compares
  tables, columns and types with the file, refuses a database that holds any row, defers the foreign keys, switches triggers
  off, inserts, checks every foreign key and row count and puts everything back. Any problem leaves the target untouched.
- An older file may not fit the newest tables. The header names the release: migrate with that release, restore, then migrate
  to the newest one.
- `backup:restore --check` only decrypts and verifies a file. Do it once a month: a backup nobody has opened is a hope.
- **Erased people** (ADR 0011) stay in older backups for at most 30 days, encrypted. After a restore, erasures made since that
  backup must be repeated; automatic ones (ADR 0027) repeat themselves. The runbook lists the steps.

### 5. Error alerts

- `Alerts` (`infrastructure/alerts`) posts to Sentry's envelope endpoint with `fetch`. **No Sentry SDK**: it hooks into HTTP,
  the console and the database by default and would have to be taught, release after release, what not to collect.
- Everything the API already logs at level `error` with an `err` is reported, from one place (pino's `logMethod` hook), so a
  feature does nothing special. A failed start (invalid configuration included), a failed role sync and an uncaught exception
  are reported before the process ends.
- **Allow-list, not redaction.** An event is built from: the error's class name and code, the code location (file, function,
  line), our own fixed log text, the logging class, the route pattern (`GET /api/v1/employees/:id`), request id, sweep step or
  job, release and environment. **Never** the error's message, a request body or URL, headers, or ids of people and
  workspaces: messages of database errors quote values. A test fails when a log text is not a fixed string.
- The same error is sent at most once in 10 minutes and at most 30 events an hour in total; Sentry groups repeats and emails.
  Sending never blocks a request and never throws; when Sentry says it is too much, it pauses.
- **A missing backup alerts too.** After each backup the job checks in with the Sentry monitor `database-backup` (expected
  daily, 12 hours of margin). When the check-in stays away (API down, hook broken, storage refusing) Sentry emails.
- Off unless `SENTRY_DSN` is set; only DSNs of the EU region (`*.ingest.de.sentry.io`) are accepted.

## Alternatives

- **`pg_dump` in a GitHub workflow**: the usual way, but the data would pass through a runner of unknown region that belongs
  to a public repository, and the owner's database password would have to be there. Rejected.
- **`pg_dump` on the API host**: not confirmed to exist in Render's Node runtime, must match the server's version, and as
  `intime_system` it stops at `_prisma_migrations`. Rejected.
- **The Sentry SDK** with `beforeSend`: see above; one missed field is a leak. Rejected.
- **Emails through Resend**: no grouping or history, and no word when the API does not start or a backup is missing.

## Consequences

- New module `backup` (uses `notifications` for the sweep, owns no table) and infrastructure `alerts`; two small dependencies
  (`age-encryption`, `aws4fetch`).
- Backups depend on the hourly hook: without `REMINDERS_URL` they are only made on days somebody uses the app.
- Up to 24 hours of data can be lost. For less, use a database plan with point-in-time recovery.
- One upload is one request of at most 5 GB, and all 30 share the free 10 GB: revisit when a file passes 300 MB.
- The schema has no sequences or generated columns; a restore would not reset them. A test fails when the first one appears.
- Not covered: errors in the browser (the web app), uptime checks of the public address, backups of anything outside the
  database (there is nothing yet).
