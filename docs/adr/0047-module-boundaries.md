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
- **One cycle is allowed for now: `attendance ↔ notifications`.**
  - The hourly sweep (`notifications/delivery/reminders.service.ts`) closes due auto check-outs with
    `attendance/auto-checkout.ts` (ADR 0009). Attendance in turn publishes through the outbox.
  - No two files import each other in a circle: `auto-checkout.ts` imports nothing from notifications, because it is
    handed a `notify` callback.
  - The way out is a sweep that modules register their timed work with, so the sweep no longer needs to know them.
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
- Not in this step:
  - boundaries in the database: modules still read the tables they need through `TenantDb` (for example the reminder
    sweep and the privacy export);
  - a check of the runtime dependency-injection wiring;
  - splitting up the shared sweep.
