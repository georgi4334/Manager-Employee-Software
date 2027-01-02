# Deployment runbook

Design and reasons: [ADR 0005](adr/0005-deployment.md). Do the setup once, in this order. Free tiers and region names
change, so confirm "EU / Frankfurt" and the free plan on each sign-up page.

## 1. Accounts and services

1. **Neon** — create a project in the Frankfurt region. Copy the **direct** (non-pooled) connection string of the owner
   role; this is `MIGRATION_DATABASE_URL`.
2. **Resend** — create an account, add and verify your sending domain (EU region), create an API key
   (`RESEND_API_KEY`). `MAIL_FROM` looks like `InTime <no-reply@your-domain.eu>`.
3. **Render** — New → Blueprint → this repository (`render.yaml`, region Frankfurt). Fill the `sync: false` variables
   (step 3). Copy the service's **Deploy Hook URL** (Settings) and its public URL (`API_ORIGIN`).
4. **Cloudflare Pages** — create a Direct Upload project (no Git integration; the pipeline deploys). Note its name
   and URL (`WEB_ORIGIN`, e.g. `https://intime.pages.dev`). In the project settings → Variables add
   `API_ORIGIN` = the Render URL (production). Create an API token with "Cloudflare Pages: Edit" and note the account id.

## 2. Database (once)

```bash
openssl rand -base64 24   # run twice: app and system password (letters/digits are safest in URLs)
psql -v app_password='…' -v system_password='…' -f ops/bootstrap-db.sql "$MIGRATION_DATABASE_URL"
```

Keep the address last: on Windows `psql` ignores every option after it.

Runtime URLs are the same host and database as the owner URL with the role names `intime_app` / `intime_system` and
their passwords, keeping `?sslmode=require`:

```
DATABASE_URL=postgresql://intime_app:<pw>@<neon-direct-host>/<db>?sslmode=require
SYSTEM_DATABASE_URL=postgresql://intime_system:<pw>@<neon-direct-host>/<db>?sslmode=require
```

Rotating a password = re-run the script with a new one and update the Render variable.

## 3. Render environment variables

`DATABASE_URL`, `SYSTEM_DATABASE_URL` (above), `JWT_ACCESS_SECRET` (`openssl rand -base64 48`, different from every
other environment), `WEB_APP_URL` (= `WEB_ORIGIN`), `RESEND_API_KEY`, `MAIL_FROM`. Optional Google sign-in: create an
OAuth client, redirect URL `<WEB_ORIGIN>/api/v1/auth/google/callback`, set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
`GOOGLE_REDIRECT_URL`. Optional AI assistant: `AI_KEY_ENCRYPTION_KEY` (32 random bytes, base64: `openssl rand -base64 32`) lets people and admins store provider keys; keep a copy, losing it makes stored keys unreadable (they must be entered again). Optional public holidays for the calendar (Bulgaria, Germany, England) come from openholidaysapi.org by default (free, no key, outbound HTTPS only); `PUBLIC_HOLIDAYS_FEED=false` switches that off and the calendar then uses its built-in Bulgarian and German days (ADR 0035). Optional reminders (forgotten check-outs and timers): `REMINDERS_TOKEN`
(`openssl rand -base64 48`); without it the hook does not exist. The other variables come from `render.yaml`.

## 4. GitHub

The environment `production` (only from `main`, one approval) and the rules for `main` (PR and green CI) are set up
(Settings → Environments, Settings → Rules). Put the secrets into the environment, not into the repository, so only an
approved release can read them: `MIGRATION_DATABASE_URL`, `RENDER_DEPLOY_HOOK_URL`,
`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`. Repository variables: `API_ORIGIN`, `WEB_ORIGIN`, `CF_PAGES_PROJECT`,
and last `DEPLOY_ENABLED=true`. Reminders (optional, `.github/workflows/reminders.yml`, hourly): repository secret
`REMINDERS_TOKEN` (same value as on Render) and variable `REMINDERS_URL` (= `API_ORIGIN`); the workflow does nothing while
`REMINDERS_URL` is empty. Merging `dev` → `main` then starts a release, which waits for your approval (see "A release" below).

## 5. First workspace (once, after the first deploy)

From your machine with the production variables in `apps/api/.env` (never commit it):

```bash
pnpm --filter @intime/api build
pnpm --filter @intime/api tenant:create --name "Acme" --slug acme --admin-email you@your-domain.eu
```

The admin receives an invitation email; open the link, set a password.

## 6. Error alerts (Sentry, EU)

Reasons and what is sent: [ADR 0048](adr/0048-backups-and-error-alerts.md).

1. Create a Sentry organization with **Data Storage Location: European Union** (it cannot be changed later) and a project
   for Node.js. Skip Sentry's own installation steps: the API needs no SDK.
2. In the organization's Security & Privacy settings, turn on "Prevent Storing of IP Addresses".
3. Check that the project's alert rule emails you about every new issue.
4. Copy the project's DSN (Client Keys). It must contain `.ingest.de.sentry.io`, otherwise the API refuses to start.
   Send a test: `SENTRY_DSN='…' pnpm --filter @intime/api alerts:test` (after a build). It appears as "AlertTest".
5. Set `SENTRY_DSN` on Render.

## 7. Backups (Cloudflare R2, EU)

Do this before the first real customer data. The backup runs in the hourly reminder call, so step 4 must have
`REMINDERS_URL` and `REMINDERS_TOKEN` set.

1. **Bucket**: Cloudflare → R2 → create `intime-backups` with **jurisdiction European Union** (it cannot be changed later).
   In its settings add
   - an object lifecycle rule: delete objects after **30 days**;
   - a bucket lock rule for all objects: **29 days**. Nobody, the API included, can delete or replace a backup earlier.
2. **Access**: R2 → API tokens → create one with "Object Read & Write" for **this bucket only**. Note the access key id, the
   secret and the EU endpoint (`https://<account>.eu.r2.cloudflarestorage.com`, without the bucket).
3. **Key pair**, on your machine, after a build:

   ```bash
   pnpm --filter @intime/api backup:keygen --out <a folder outside the project>/intime-backup-key.txt
   ```

   Put the file in a password manager and in one other safe place. **Without it no backup can be opened**, and nobody can
   replace it. The command prints the public key.

4. **Render**: `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` and
   `BACKUP_AGE_RECIPIENT` (the public key, one long line). Set all five or the API refuses to start.
5. **Prove it**: run the `Reminders` workflow by hand. Its answer says `"backups":1` and the bucket holds
   `intime-<date>.jsonl.gz.age`. Download the file and check it (below). Sentry now shows the monitor `database-backup`
   and emails when a day passes without a backup.

### Check a backup (monthly)

```bash
pnpm --filter @intime/api backup:restore --file <downloaded file> --key <key file> --check
```

It decrypts the whole file and says when it was made, by which release and how many rows it holds. It needs no database.

### Restore a backup

1. Stop the API (Render → Suspend), so nobody works in a database that is about to be replaced.
2. Download the newest good file and check it as above. Note the **release** it names.
3. Create a new empty database (Neon, Frankfurt) and run `ops/bootstrap-db.sql` on it (step 2 of this runbook).
4. Migrate it with that release, then restore:

   ```bash
   git checkout <release> && pnpm install && pnpm turbo run build --filter=@intime/api
   MIGRATION_DATABASE_URL='<new database, owner>' pnpm --filter @intime/api db:deploy
   RESTORE_DATABASE_URL='<new database, owner>' pnpm --filter @intime/api backup:restore --file <file> --key <key file>
   git checkout main
   ```

   It works completely or changes nothing. It refuses a database that already holds rows.

5. Point `DATABASE_URL` and `SYSTEM_DATABASE_URL` (Render) and `MIGRATION_DATABASE_URL` (GitHub) to the new database, keep
   `AI_KEY_ENCRYPTION_KEY`, resume the API and run the Deploy workflow: it applies newer migrations.
6. **Repeat erasures** (GDPR): people erased after the backup are back. If the old database still answers, list them with
   `SELECT created_at, tenant_id, entity_id FROM audit_log WHERE action = 'privacy.erased' AND created_at > '<backup time>'`
   and erase them again; otherwise ask HR of every workspace. Automatic erasures repeat themselves.
7. Tell the workspaces what is lost (everything after the backup), that everybody signs in again and that open invitations
   must be sent again. A notification from around the backup may arrive twice.

## Operations

- **Slow first request** is normal (API and database wake up); the app shows a banner.
- **Logs**: Render dashboard (structured JSON, request ids, no personal data).
- **Rollback**: see "Roll back" below. Never edit a migration that has been deployed.
- **Failed deploy workflow**: see "A release" below.
- **Alerts**: Sentry emails about unexpected errors, a failed start and a missing backup. The request id of an alert leads
  to the full log line on Render.
- **Open items**: errors in the browser, uptime check of the public address, custom domain + SPF/DKIM.
- **Reminders**: the `Reminders` workflow calls `POST /api/v1/internal/reminders/run` every hour (it also wakes the
  free API). Check its runs in GitHub → Actions; a `401` means the two `REMINDERS_TOKEN` values differ, a `404` that
  Render has none. Each record is reminded once.

### Calendar links: check once, at the first release

Google and Outlook can only read an address that is online, so this could not be tried before (ADR 0054).

1. In InTime: Calendar → Connect, once for Google, Outlook and iPhone. Paste each address where the page says.
2. Each calendar shows the events, and the list in InTime says "read".
3. Wait until the API sleeps (15 minutes without visitors), then add one more calendar. If it reports that the address cannot be
   read, it gave up before the API was awake. A Render plan that does not sleep solves it; until then, connect while InTime is open.
4. Render → Logs: the requests end in `/calendar/feed/[redacted]`. Cloudflare and Render see the whole address before InTime does: look
   in both for request logs of their own, and keep those off.

### A release

The Deploy workflow starts after CI on `main`, or by hand (Actions → Deploy → Run workflow), and waits for your approval
(open the run → Review deployments → `production` → Approve and deploy). It releases only the newest commit of
`main` with a green CI. A red run means the new version is **not** completely live; running it again is always safe.

| It stopped at                      | What visitors have now                | What to do                                                                              |
| ---------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------- |
| "It is the newest commit of main…" | The old version                       | Release the newer commit instead, or wait for CI                                        |
| "Apply database migrations"        | The old version                       | See "A migration failed"                                                                |
| "Release the API"                  | The old version, on the new database  | Render → Events and Logs say why it did not start. Fix it through a PR, or run it again |
| "Release the web app"              | Old or new web app on the new API     | Look at Cloudflare → Pages → Deployments, then run it again                             |
| "The web app reaches the API"      | The new version, but it does not work | Check `API_ORIGIN` in the Pages settings. Otherwise roll back                           |

Which commit runs: `<API_ORIGIN>/health/ready` (`release`) and `<WEB_ORIGIN>/release.txt`.

### Roll back

For a new version that misbehaves, when a fix would take longer. Not for wrong data: the older version sees the same data
([ADR 0050](adr/0050-safer-releases.md), section 3).

1. Cancel a Deploy run that still waits for approval. The rollback would wait for it.
2. Actions → **Roll back** → Run workflow, on `main`. The job "plan" says what runs now and what comes back.
3. **Read both names**, then approve. If the release that would come back was itself rolled back earlier, decline and go
   forward with a fix.
4. Put the fix or a revert on `main` before the next release. Running Deploy again would bring back the same bad version.

It goes back one release only, and refuses if that has already happened or if the newest release never went live. The database
stays as it is. Notifications of a type that only the newer version knows wait for it, up to 7 days. The system roles get the
permissions of the older version and get the new ones back with the next release.

**In a hurry, or if GitHub is down**: Cloudflare → Pages → Deployments → "Rollback to this deployment" on the older one, then
Render → Deploys → roll back to the previous one (possible for 7 days). Always the web app first.

### A migration failed

The old version keeps running, and nothing of the failed file is left in the database: each file is one transaction
([ADR 0050](adr/0050-safer-releases.md)). Prisma refuses every further release (`P3009`) until the file is marked as undone.

1. **See why.** The log of the workflow names the migration and the error code. The log is public, so it leaves out the full
   text. This shows it, on your machine only. It runs the file without its last line, so it changes nothing:

   ```bash
   grep -v '^COMMIT;$' apps/api/prisma/migrations/<name>/migration.sql | psql -q -v ON_ERROR_STOP=1 -f - "$MIGRATION_DATABASE_URL"
   ```

   No error at all: the table was busy for more than 5 seconds, and the file itself is fine.

2. **Mark it as undone:**

   ```bash
   MIGRATION_DATABASE_URL='<production, owner>' pnpm --filter @intime/api exec prisma migrate resolve --rolled-back <name>
   ```

3. **Try again.** A busy table: run the Deploy workflow again. A real error: correct the file through a PR and keep its name.
   This is the only
   time an existing migration may be edited, because production never applied it. Where it did run (your own database),
   `db:deploy` carries on, but `db:migrate` will ask to reset that database.

Two exceptions:

- **A file with `CREATE INDEX CONCURRENTLY`** has no transaction. Skip step 1 (it would run for real; Prisma shows the
  reason itself) and remove the unusable index before trying again: `DROP INDEX CONCURRENTLY IF EXISTS "<index>";`
- **The first 33 migrations** have no transaction either. They only ever run on an empty database. If one fails there, start
  again with a new, empty database.
