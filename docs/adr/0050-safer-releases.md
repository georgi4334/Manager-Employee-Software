# ADR 0050 — Safer releases

Status: **accepted** (2026-12-31), steps 1 to 4 built · Builds on [ADR 0005](0005-deployment.md), [0012](0012-e2e-and-accessibility.md), [0048](0048-backups-and-error-alerts.md)

## Context

The pipeline of ADR 0005 exists but has never released anything (`DEPLOY_ENABLED` is not set). Before the first customer it
should answer four questions with yes:

1. Did the version we tested really go live?
2. Does the running version survive every database change?
3. Can we go back within minutes?
4. Can nothing reach production by accident?

Today the answer to each is no:

| #   | What happens today                                                                                                                                                                                                | What can go wrong                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 1   | The deploy hook returns as soon as Render **starts** to build. The smoke test runs right after it, while the old version still answers.                                                                           | A release that never starts is reported as a success.                              |
| 2   | The hook names no commit, so Render takes the newest one of `main`.                                                                                                                                               | A commit goes live that CI has not finished checking.                              |
| 3   | The web app is published right after the hook, minutes before the new API runs.                                                                                                                                   | New pages call requests the old API does not know.                                 |
| 4   | "Migrations stay compatible with the previous release" is a sentence in `CLAUDE.md`. Nothing checks it.                                                                                                           | The running version breaks the moment the migration runs, and so does a rollback.  |
| 5   | Prisma runs a migration statement by statement. Tried on 2026-12-31: a migration that fails in the middle stays **half applied**, and every later release is refused (`P3009`). None of our 33 has a transaction. | One bad migration blocks all releases until somebody repairs the database by hand. |
| 6   | A migration waits for a lock as long as it takes, and every request to that table queues behind it.                                                                                                               | One long query plus one `ALTER TABLE` stops the app.                               |
| 7   | A rollback is one line in the runbook and covers the API only.                                                                                                                                                    | Nobody has tried it, and the web app stays on the new version.                     |
| 8   | The Deploy workflow can be started by hand from any branch, without a look at CI. `main` has no active protection.                                                                                                | An unfinished branch goes to production.                                           |
| 9   | The old API drops an event type it does not know for good (`Unknown event type`). Old and new run side by side for at least a minute in every release.                                                            | Notifications of a new type are lost during a release or a rollback.               |
| 10  | The Deploy workflow starts after every CI run whose branch is **called** `main`. That includes a pull request from a stranger's copy of this public repository.                                                   | Foreign code runs with the production secrets.                                     |

## Decisions

### 1. The order of a release

```text
CI green on main ──► approve (one click) ──► migrations ──► API: exactly this commit
                                                                   │
                                          wait until it says "I am this commit"
                                                                   │
                                    web app of the same commit ──► checks ──► done
```

- The hook gets the commit: `…&ref=<sha>`.
- `GET /health/live` and `/health/ready` also answer the commit they run (`release`, from `RENDER_GIT_COMMIT`). The pipeline
  waits up to 30 minutes until `/health/ready` names the new one. Render gives a new version 15 minutes to become healthy and
  keeps the old one running if it does not; the pipeline then stops **before** the web app is published.
- The pipeline writes the commit into the web build, as `/release.txt`. The last check compares both and still expects `401` from
  `/api/v1/auth/me` through the proxy.
- **What may be released**: the newest commit of `main` whose CI was green for a push, never a pull request. This is checked
  after the approval, also for a run started by hand or repeated. An old run that is approved late would otherwise put an
  old version on top of a newer database.
- **The log of the pipeline is public.** Prisma's messages can name the database server or quote a row, so `db:release` passes
  on only harmless lines. For a failed migration it finds the reason by running the file once more and taking it back, and
  prints the error code with the names of tables and columns, never values.
- The commit is no secret: the repository is public, and the names of the published files show the version already.
- Render's own health check stays `/health/live`. `/health/ready` would ask the database every few seconds and keep it from
  sleeping, which uses up its free hours. A missing database is noticed anyway: the role sync before each start needs it.

### 2. Database changes in two releases

A change that removes or tightens something takes two releases: first add the new and stop using the old, then remove it.
Two checks replace the good intention:

- **A test reads every new migration** (`apps/api/test/migrations.test.ts`; the 33 existing ones are exempt). It must
  - start with `BEGIN;` and `SET LOCAL lock_timeout = '5s';` and end with `COMMIT;`. Tried: a failed migration then leaves
    nothing behind. `CREATE INDEX CONCURRENTLY` cannot run in a transaction and gets a file of its own;
  - not drop a table, a column or a default, rename anything, make a column required, change its type or add a required column
    without a default, unless its first line says `-- contract: not used since <commit>`.
- **The previous release runs against the new database.** For a PR into `main` with a new migration, CI applies the new
  migrations and then runs the API database tests of the code that is on `main` now. This is the proof; the test above only
  gives the early hint. Only the schema guard is left out: it compares the database with a list of tables that the older
  version cannot know.
  - It does not show how the older version copes with **rows** that only the new one writes, such as a new type of event.
  - It compares with `main`, so `main` should be what runs: approve a release before merging the next PR. Otherwise the next
    one brings both sets of migrations at once, and nobody tested the version that runs against the second set.

What building the checks taught:

- The transaction has a price: when a statement fails, Prisma reports only "current transaction is aborted". The runbook has a
  command that shows the real reason and changes nothing.
- `db:migrate` now only **writes** the file, and `db:deploy` applies it. Before, it did both at once, and adding the
  transaction afterwards made Prisma ask to delete the whole local database.
- Prisma reads and writes **every** field of the schema, also one our code no longer uses, so dropping its column still breaks
  the older version. To remove a column: in the first release mark the field `@ignore` in `schema.prisma` (it must be optional
  or have a default). That changes nothing in the database and takes the field out of the client. In the next release delete
  the line; `db:migrate` then writes the `DROP COLUMN`, which needs the `-- contract: …` line.

The same rule for requests: for one release the API still accepts what the previous web version sends. A new field is optional
first, and a removed one is still allowed, because somebody has an old tab open.

An event or email the API does not understand, because its type or its content is newer, goes back into the queue for a minute
and is given up after 7 days ([ADR 0004](0004-notifications.md)). Permissions of a newer version were ignored already.

### 3. The way back

- **Workflow "Roll back"**: started by hand. A first job looks up the release before the running one and shows both, then one
  click approves. It publishes the older web app first and then the older API, and never touches the database.
- It uses the same building blocks as a release (`.github/actions`), so the way back is tried out with every release.
- What was released is read from the runs of Deploy, not from GitHub's deployment list, which would also count rollbacks. A
  run counts once it reached the database. What runs now is what the API says.
- **One release back, not further.** Older versions were not tested against today's database. The workflow therefore refuses
  after a rollback, and when the newest release changed the database but never went live.
- **In a hurry**: Cloudflare Pages → Deployments → "Rollback to this deployment", then the same on Render. Both reuse what is
  already built. Render's free plan keeps a build for 7 days.
- The order is the reverse of a release, so no web app ever runs against an API that is older than itself.
- A rollback does not change `main`. The next release brings the same code again, so the fix or a revert has to come first.
- **Wrong data** is not a reason to roll back: the old version sees the same data. Repair it with a new migration, or look at
  an earlier state: Neon goes back up to 6 hours on the free plan, after that the daily backup (ADR 0048). Going back to an
  earlier database loses everything entered since, so it is the last resort. The pipeline prints the time just before the
  migrations. Before a migration that rewrites data, take the one manual snapshot the free plan has.

### 4. Who may release

- **Environment `production`** on GitHub: only the branch `main`, one approval (yours). The secrets are readable there only.
- **Rule set for `main`** ("main: pull request and green checks"): changes through a PR only, `verify`, `previous-release`
  and `e2e` must be green, no force push, no deletion. It applies to the owner too. No approval of the PR is asked for,
  because nobody can approve their own. The older rule set "Do's/Don't" stays switched off: it also forbids every update of
  `main` and asks for a linear history, which would block our merges.
- **A push to `dev` must not start CI.** GitHub looks only at the newest run of a workflow for a commit, and a job skipped
  there counts as passed. A push to `dev` used to skip `e2e` in the same workflow and could so have made a PR look ready
  before its browser tests. It now has its own workflow, `dev.yml`, with the same checks as `verify`.

### 5. Rehearse it once

The first release goes to production with an invented workspace, before any customer exists. Then, on purpose: a version that
does not start, a migration that fails, a rollback, and a restore from the backup. What the runbook gets wrong is corrected.

## Steps

Each step is one PR and useful on its own.

| Step      | What                                                                                                                                                                                | Who                                  | Done when                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------- |
| 1 (built) | Migration test, transaction and lock limit, runbook "a migration failed"                                                                                                            | Claude                               | The test refuses each forbidden statement and accepts the allowed ones                    |
| 2 (built) | `release` in the health answers, `/release.txt`, new order in `deploy.yml`, commit in the hook, CI check for runs started by hand, the real reason of a failed migration in the log | Claude                               | The pipeline fails when the old version keeps answering (tested with a small fake server) |
| 3 (built) | Previous release against the new database, in CI                                                                                                                                    | Claude                               | A trial migration that drops a used column turns the PR red; an added column stays green  |
| 4 (built) | Workflow "Roll back", unknown event types are tried again, runbook                                                                                                                  | Claude                               | Unit and database tests for the events; the workflow itself is proven in step 6           |
| 5 (done)  | Environment `production` and rule set for `main`                                                                                                                                    | Claude, with the owner's ok          | A direct push to `main` is refused, a merged PR waits for your click                      |
| 6         | Accounts from the runbook, first release, rehearsal                                                                                                                                 | You, with Claude reading the results | All four failures were caused on purpose and handled with the runbook                     |

Steps 1 to 5 need no hosting account and cost nothing. The new CI job only does something for PRs that contain a migration.

## Decided by the owner (2026-12-31)

1. **Every release waits for one click**, instead of going out on its own once CI is green. The owner chooses the moment, for
   example not on a Friday evening.
2. **No permanent test system for now.** A second Render service would share the same 750 free hours a month, and every
   release would have two places to look after. The rehearsal covers the risk until real customers exist; after that it is
   the first thing to add.

## Consequences

- A release takes longer, because the pipeline waits for Render's build and start. The app keeps running meanwhile.
- Removing a column takes two releases.
- A red pipeline means "the new version is not live", which it does not today.

## Not included

- **Automatic rollback.** Render already refuses a version that does not start. For anything else a person should look first.
- **Releasing to a part of the users, or two full systems side by side.** Not possible on the free plans.
- **Building once and shipping that file.** Render builds again from the same commit and lock file. Worth it with a paid plan.
- **An uptime check of the public address.** Useful, but it needs an outside service; it stays an open item in the runbook.

## Sources

Read on 2026-12-31; free plans change, so look again when creating the accounts.
[Render: deploys and hooks](https://render.com/docs/deploys) · [Render: rollbacks](https://render.com/docs/rollbacks) ·
[Render: free plan](https://render.com/docs/free) · [Neon: plans](https://neon.com/docs/introduction/plans) ·
[Cloudflare Pages: rollbacks](https://developers.cloudflare.com/pages/configuration/rollbacks/) ·
[GitHub: environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)
