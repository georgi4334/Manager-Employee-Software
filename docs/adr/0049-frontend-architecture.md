# ADR 0049: Front-end architecture (bulletproof-react)

Status: accepted (2026-12-30)

## Context

`apps/web` grew to 34 feature folders and about 500 files. It worked, but nothing held its structure together:

- **80 links between features.** Any feature could import any file of another one: `dashboard` read 19 features, and
  every feature read `auth`. Fifteen files in `features/` and one in `shared/` imported from `app/`, the wrong way
  round.
- **One script for everything.** The router imported every page, so the login page downloaded all of them: 1.33 MB of
  JavaScript.
- **No error boundary.** One rendering error anywhere left a blank screen.
- **Flat folders and mixed names.** Pages, components, hooks, schemas and requests lay side by side; 187 files used
  PascalCase, the rest kebab-case.

The owner decided that the web app follows
[bulletproof-react](https://github.com/alan2207/bulletproof-react) from now on: this refactor, and every later
refactor, feature, security change and design that touches the front-end. That guide asks to follow its principles
rather than copy it, so this ADR says what we take over, how it is enforced and where we differ on purpose.

## Decision

### Structure

```
apps/web/src
├── app/          puts the app together: app.tsx, provider.tsx, router.tsx,
│   ├── routes/       one file per page, plus what only that page composes
│   ├── guards/       who may open a route
│   ├── layout/       side menu, header, phone bar
│   └── navigation/, palette/, inbox/   screens and lists that read many features
├── features/     one folder per area, only the subfolders it needs:
│   └── <name>/{api,components,hooks,stores,utils}
├── api/          requests that more than one feature needs (<area>/get-….ts)
├── components/   shared components: ui/, layouts/, errors/
├── config/       env.ts, paths.ts
├── hooks/  lib/  stores/  utils/     shared code
├── i18n/  styles/                    texts and design tokens
└── testing/      mock API and helpers for tests
```

Three rules, all checked by lint (`intime-web/architecture` in `apps/web/eslint/architecture.mjs`, and
`import-x/no-cycle`):

1. **One direction: shared → features → app.** Shared folders never import `features/` or `app/`; features never import
   `app/`.
2. **Features do not import each other.** What two features need is shared code (`api/`, `components/`, `hooks/`,
   `lib/`, `utils/`). A screen that shows several features is put together in `app/`: a route passes one feature's
   component to another as `children` or a prop. That is why the dashboard's widgets, "Waiting for me" and the search
   dialog live in `app/`.
3. **No barrel files.** Import the file that has the code. (`index.ts` that re-exports makes Vite load everything.)

Imports use `@/…`; inside one feature, or one folder of `app/`, they are relative. File and folder names are
kebab-case, components stay PascalCase in code.

### Pages

- A route file (`app/routes/<area>/<page>.tsx`) reads the address and permissions and composes feature components. It
  has a default export and is listed in `router.tsx` with `page(paths.x, () => import(…))`, so each page is its own
  script. A file is split before it passes about 300 lines.
- Pages link through `paths` (`config/paths.ts`): `paths.goals.detail.getHref(id)`, never a typed address.
- While a script loads, the old page stays with a thin line at the top; on the first visit the menu is already there and
  placeholders fill the page. Pointer or focus on any link starts loading its page (`preloadOnIntent`).
- After a release an open tab may ask for a script that no longer exists. Going there then reloads the app by itself,
  at most once a minute and only with a connection (`lib/reload.ts`); otherwise the page says so and offers the button.
  Loading in advance never reloads anything.

### Requests

One file per request, in `features/<name>/api/` or, when several features need it, in `api/<area>/`:

```ts
// features/goals/api/get-goals.ts
export const getGoals = (params: ListParams) => apiRequest<GoalList>(`/goals?…`);

export const getGoalsQueryOptions = (params: ListParams) =>
  queryOptions({ queryKey: goalKeys.list(params), queryFn: () => getGoals(params) });

export const useGoals = (params: ListParams) => useQuery(getGoalsQueryOptions(params));
```

- A file has the fetcher, for reads the query options, and the hook. Types and schemas come from `@intime/contracts`:
  the API validates with the same ones, so they are not repeated here.
- Query keys come from the area's `keys.ts`. Whoever reads the same data elsewhere (the inbox, the palette, a
  prefetch) uses the query options, never a key typed again.
- Only files in an `api/` folder and `lib/` call `apiRequest`.

### State

- Component state first; lift it only when two components need it.
- Server data: TanStack Query. Forms: react-hook-form with Zod. What a link should reproduce (tab, filter, search):
  the address. The few global choices of this browser (theme, collapsed menu): Zustand in `stores/`.

### Errors

- An error boundary per level: the app (`components/errors/app-error.tsx`), the page (`PageError` in
  `app/layout/page-states.tsx`; the menu stays usable, the next page starts fresh) and each dashboard widget
  (`react-error-boundary`). They show a translated text and a way on ("Reload the page", "Try again"), never the error.
- API errors go through `lib/api-client.ts` (session refresh, timeouts) and `useMessages().apiError`.

### Security

- Tokens stay in httpOnly cookies; nothing about the session goes into `localStorage`.
- Text from people is rendered as text. `dangerouslySetInnerHTML` is refused by lint.
- Permission checks in the browser (`lib/authorization.tsx`) are cosmetic; the API decides.
- Build settings (`VITE_…`) are readable by everybody. `config/env.ts` checks them at start and is the only place that
  reads them.

### Tests

- Mostly integration tests: `renderApp(path)` with the mock API (MSW), next to the route. Unit tests for shared
  components and pure functions, next to the file. End-to-end tests with Playwright.
- Tests look for what a person sees (roles, labels), checked by `testing-library` and `jest-dom` lint rules. Three
  rules are off because they do not fit our helpers and the decorative charts; the reasons stand in the lint config.
- `renderApp` loads every page beforehand, so no test waits for a script; loading, failing and reloading have their own
  tests (`app/router.test.tsx`), which also check that every menu entry and every address in `paths` has a page.

## Where we differ, and why

| bulletproof-react              | InTime                               | Why                                                                                   |
| ------------------------------ | ------------------------------------ | ------------------------------------------------------------------------------------- |
| Axios with interceptors        | `apiRequest` on `fetch`              | Same job (refresh, timeout, one error type) without a dependency.                     |
| Toast for every failed request | The message stands where it happened | A form error belongs at the form; screen readers get it as an alert.                  |
| Schemas next to the request    | `@intime/contracts`                  | One schema for API and web cannot drift apart.                                        |
| Storybook                      | Not used                             | One developer; every page is scanned with axe and tested. Revisit with a second one.  |
| `jsx-a11y` lint                | axe on every page, end to end        | It does not support our ESLint version, and axe sees the real page, colours included. |
| `__tests__` folders            | `x.test.tsx` beside `x.tsx`          | Closer to the code, and what the whole monorepo does.                                 |
| Loaders in the router          | Query hooks in the page              | Pages already show skeletons; one place decides about loading and errors.             |
| `react-helmet` for titles      | Not used                             | The app has one title; nothing is indexed.                                            |

Older ADRs name files by their old place. The new one follows from the rules above: `shared/ui/x` is
`components/ui/x`, `shared/lib` became `hooks/`, `lib/` and `utils/`, `features/<x>/XyzPage.tsx` is a route.

## Consequences

- A page can be changed, moved or deleted without looking through other features, and the compiler plus lint say what
  still needs it.
- More, smaller files. The name of a request is the name of its file.
- The script every visitor downloads fell from 1.33 MB to 0.71 MB (0.21 MB compressed), nearly all of it React, the
  router and the other libraries. Each page adds its own part on the first visit.
- The sixteen source files that were still longer than 300 lines (the date picker, the search dialog, the event and task
  forms, the leave settings, the dashboard and calendar pages, …) were split on 2026-12-31 without a change for the
  person using them. What draws became a component, state and handlers a hook, rules a pure function with tests. Test
  files may be longer, up to about 1,000 lines; the three longest (calendar, leave, attendance) were split by topic and
  share their sample data in `testing/<area>-fixtures.ts`.
- **Not done yet:** reporting browser errors. The API reports its own (ADR 0048); doing the same for the browser needs a
  decision on what may leave it, so it gets its own ADR.
