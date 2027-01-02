# ADR 0047: Module boundaries in the API

Status: accepted (2026-12-23)

## Context

The API is a modular monolith: 28 NestJS modules under `apps/api/src/modules`, one database, one deployment. Nothing
stopped a module from importing any file of another module, and over time that happened:

- 13 modules imported generic helpers (`notFound`, `conflict`, `dateOut`, `workspaceToday`, ...) from
  `projects/projects.shared.ts` and `projects/projects.present.ts`. So `privacy` depended on `projects`, which closed a
  cycle `projects → notifications → privacy → projects`.
- The global `AuthGuard` lived in `common/auth` and imported services of the `auth` and `roles` modules. The shared layer
  depended on features.

Reviews don't catch these links. They are also what makes a module hard to change, or to move out of the monolith later.

## Decision

- **One map, checked by lint.** `apps/api/eslint/modules.mjs` lists every module with:
  - `uses`: the modules it may import from;
  - `exposes`: the files (path inside the module, without extension) that other modules may import.

  A module's Nest module files (`*.module.ts` at its root) are always public. Everything else is internal. Controllers,
  tests and Nest module files are never listed in `exposes`.

- **The rule** is `intime/module-boundaries`. It is a local rule (`apps/api/eslint/module-boundaries.mjs`), turned on
  for `apps/api/src/**/*.ts` in the root `eslint.config.mjs`. It resolves every relative import, re-export, dynamic
  import and `import('…')` type, and refuses four things:
  - `internal`: an internal file of another module.
  - `undeclared`: a module the importer does not list in `uses`, even through a public file.
  - `unknownModule`: a module missing from the map.
  - `layer`: any import of `modules/` from the shared layers `common/`, `infrastructure/`, `config/` and `generated/`.

  A module imports freely inside its own folder. The entry points (`main.ts`, `app.module.ts`, `app.factory.ts`,
  `src/cli`) put the app together. They may import the public files of any module without a `uses` entry. Unit tests
  next to the code are checked. Tests under `apps/api/test` are not, because the integration tests wire up whole
  modules.

- **The map stays true.** `test/module-boundaries.test.ts` checks that:
  - every module folder is listed, and nothing else;
  - every exposed file exists;
  - no declared dependency or exposed file goes unused;
  - every import in `src` passes;
  - the root config turns the rule on with this map;
  - the graph of `uses` has **no cycle** except those in `ALLOWED_CYCLES`. Each listed cycle has a reason, and a listed
    cycle that disappears must be removed from the list too.
- **No cycle is allowed.** `ALLOWED_CYCLES` can hold an exception with its reason, but it is empty.
  - The last cycle was `attendance ↔ notifications`: the hourly sweep called `attendance/auto-checkout.ts` directly
    (ADR 0009), while attendance publishes through the outbox.
  - It went with the sweep registry (ADR 0017). Attendance registers its auto check-out with `SweepRegistry`
    (`notifications/sweep.ts`) at startup, and the sweep runs what is registered without knowing the module.
- **The sweep knows no feature.** The reminders it used to run itself (open records, timers, calendar events,
  checklist steps) are steps too, each registered by its own module and reading that module's tables (ADR 0017).
  `notifications` keeps the runner, the registry and the outbox.
- **Notifications import no module.** The worker and the hook used to call `privacy`'s `RetentionRunner` themselves.
  Privacy now registers it as the sweep job `erased` (`RetentionSweep`); a job, not a step, because it runs on its
  own transactions and once a day per workspace (ADR 0017). `notifications` `uses` nothing, `privacy` uses
  `notifications` for the registry, and `RetentionRunner` is no longer public.
- **Employees import no feature.** A start or a departure used to call seven modules from `EmployeesService`.
  Modules now register hooks with `EmployeeLifecycle` (`common/lifecycle/employee-lifecycle.ts`, a global provider)
  from a small `*.lifecycle.ts` provider each: `projects`, `time`, `goals`, `one-on-ones`, `leave` (inherited leave
  approvals) and `checklists` (also on creation). `OrganizationService.assign` calls the hook `managerChanged` the same way
  (ADR 0052: `one-on-ones` ends what was planned with the former manager). A new time zone of the workspace is announced the
  same way through `WorkspaceLifecycle`. `UsersService.disable` calls `accountDisabled` when an account ends and the person
  stays (ADR 0055: `requests` hands over to HR). `employees` keeps only what belongs to the record itself: the account
  (`users`) and the reporting line (`organization`).
  - Order of a deactivation, in one transaction: account disabled, reports move up (ADR 0007), the record becomes
    `inactive` with its termination date, then the hooks in registration order. Hooks see that state, get the former
    reports (`formerReportIds`) and must not depend on each other; a failing hook rolls everything back.
  - `employees` now `uses` only `audit`, `auth`, `organization`, `roles` and `users`.
- **Every table has an owner.** `apps/api/eslint/tables.mjs` gives each module:
  - `owns`: the tables it creates and changes; every table of `prisma/schema.prisma` has exactly one owner;
  - `reads`: other modules' tables it reads;
  - `writes`: other modules' tables it also changes.

  Reading another module's table stays allowed, because joining through services would cost queries for no safety
  gain (RLS already scopes every read), but it must be declared, so the coupling shows up in review. Writes into another
  module's table are the exception, each with its reason in the map: auth creates accounts, organization keeps the
  reporting line on `employee` and touches team goals, workspace settings edit the tenant row and the default
  country, privacy reaches every table with personal data (ADR 0011: a new such table is added to its lists too), and
  tenants provisions workspaces and fills the demo seed.

  `test/table-ownership.test.ts` scans `src/modules` with the TypeScript compiler: Prisma delegate calls
  (`tx.leaveRequest.findMany(...)`, `this.system.tenant...`, as reads or writes by the method) and table names in raw SQL
  (`$queryRaw`, `$executeRaw`, the `Unsafe` calls and `Prisma.sql`: `FROM`/`JOIN` read, `UPDATE`/`INSERT INTO`/
  `DELETE FROM` write). It fails on an undeclared access (naming file and line), on a declared access the code does not
  make, and on a table without exactly one owner. It does not see nested writes or relation reads (`include`, a
  relation in `select`), nor `common/` and `infrastructure/` (`DbOrgRelations` reads `employee`).

- **The wiring matches the map.** `test/di-wiring.test.ts` boots the real application with a mocked database (like the
  route inventory) and reads Nest's module container. Every module folder must be wired into `AppModule`; a module's
  Nest imports and everything its providers and controllers inject (constructor types, `@Inject` tokens, factory
  inputs) may come only from modules in its `uses`. This covers what lint cannot see: a global module or a token reaches
  a provider without a file import. The global feature modules are a fixed list (`audit`, `notifications`, `roles`),
  because they skip the imports list. The test also checks the registrations: the sweep steps (auto check-outs before
  the open-record reminder), the sweep job `erased` and the six employee hooks.

- **Clean-ups made together with the rule** (code moved, behaviour unchanged):
  - The generic helpers left `projects`:
    - `common/errors/app-errors.ts`: `notFound`, `forbidden`, `conflict`, `invalid`, `guardUnique`;
    - `infrastructure/prisma/db-values.ts`: `dateIn`, `dateOut`, `escapeLike`;
    - `infrastructure/tenancy/workspace-today.ts`: `workspaceToday`.

    `projects` keeps its own selects and presenters. This removed the `projects → notifications → privacy → projects`
    cycle.

  - `AuthGuard` moved to `modules/auth/auth.guard.ts`. It is still registered globally in `AppModule`, in the same order:
    OriginGuard, then AuthGuard, then PermissionGuard. `common/auth` keeps the decorators, `PermissionGuard`,
    `AuthorizationService` and `DbOrgRelations`, none of which depend on a module.

## Consequences

- A new dependency between modules, or a new public file, is a one-line change to `modules.mjs` that shows up in
  review. The lint message names the entry that is missing.
- A new module must be added to the map; the test fails otherwise.
- A new table is an `owns` entry; reading or writing another module's table is a `reads`/`writes` entry. The test names
  the file and line of the access that is missing from the map.
- A new global module, sweep step, sweep job or employee hook changes `test/di-wiring.test.ts` on purpose.
- Not covered: nested writes and relation reads, and table access from `common/` and `infrastructure/`.
