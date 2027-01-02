# ADR 0002 — Authentication

Status: accepted · Phase 0 step 6 · Builds on [ADR 0001](0001-multi-tenancy-rls.md)

## Context

InTime is invite-only B2B software: HR/Admin invite employees; nobody signs up on their own.
People sign in with email + password or with Google. The same email may exist in more than one
workspace (tenant), e.g. a consultant working for two companies. Sessions must be revocable
immediately (disabled employee, password reset) and survive the free-tier cold starts.

## Decisions

### Accounts

- `app_user` is tenant-scoped (RLS): `email` is unique **per tenant**, stored lower-cased and trimmed.
  Status: `invited` → `active` → `disabled`.
- `auth_identity`: one row per sign-in method: `password` (argon2id hash) or `google` (Google `sub`).
- Child tables reference their parent by **(`tenant_id`, id)** composite foreign keys, so a row can never point
  at a user or session of another tenant (PostgreSQL foreign-key checks ignore RLS). Allowed values
  (status, provider, purpose) are enforced by check constraints.
- No self sign-up. The first workspace and its admin are created by the platform operator with the
  CLI (`pnpm --filter @intime/api tenant:create`), which prints the admin's invitation link.
  Inviting further users through the API arrives with RBAC (step 7).

### Passwords

- argon2id, OWASP parameters (m = 19 MiB, t = 2, p = 1) via `@node-rs/argon2` (prebuilt, no native build).
- 12–128 characters (upper bound prevents hashing-cost abuse), must not contain the email's local part.
- Unknown email → a dummy hash is still verified, so response time does not reveal which emails exist.

### Which workspace?

- Login takes `email`, `password` and an optional `workspace` (slug).
- Candidates = active users with that email (cross-tenant lookup, system role). The password is checked
  against each candidate. Only **after** a password matched more than one workspace does the API answer
  `409 TENANT_SELECTION_REQUIRED` with those workspaces, so the list never leaks to someone without the
  password. With `workspace` given, only that one is considered.

### Sessions and tokens

- A `session` row per sign-in: absolute lifetime 30 days, revocable.
- **Access token**: JWT (HS256, `jose`), 15 minutes, claims `sub` (user), `tid` (tenant), `sid` (session).
  Every request also checks that the session is not revoked and the user is still active (one indexed
  query, run as that tenant through `TenantDb`), so disabling a user or resetting a password logs them
  out immediately, not after 15 minutes.
- **Refresh token**: 32 random bytes, only its SHA-256 hash is stored (`refresh_token`), 14 days, never
  beyond the session's end. **Rotated** on every refresh. Re-use of an already-rotated token:
  - within 30 s → treated as a harmless race between browser tabs: 401, nothing revoked;
  - later → treated as theft: the whole session is revoked.
- Tokens travel only in **httpOnly cookies** (never readable by JavaScript, so XSS cannot steal them):
  `intime_at` (path `/api`) and `intime_rt` (path `/api/v1/auth`), `SameSite=Lax`, `Secure` in production.
- **Deployment requirement:** the web app and API must be _same-site_ (e.g. `app.example.eu` +
  `api.example.eu`, or the web host proxying `/api` to the API). Browsers block third-party cookies, so
  `*.pages.dev` + `*.onrender.com` would not work. Recorded for the deployment step.
- **CSRF**: `SameSite=Lax` plus an Origin check: state-changing requests carrying an `Origin` header not in
  `CORS_ORIGINS`/`WEB_APP_URL` are rejected with 403.

### One-time tokens (invitation, password reset)

- `auth_token` rows: purpose, SHA-256 hash, expiry (invite 7 days, reset 1 hour), `used_at`.
  Claimed atomically, so a link works exactly once. Raw tokens exist only in the email link.
- Accepting an invitation sets the password, activates the user and signs them in.
- Password reset: `forgot` always answers 202 (no account enumeration); `reset` sets the new password and
  revokes every session of that user.

### Clean-up of ended sign-ins (update, 2026-12-30)

Every refresh adds a `refresh_token` row, and nothing but an erasure ever deleted sessions, tokens or links. They are
personal data (who signed in when) with no use once they ended, so the hourly sweep (ADR 0017, step `signIns`,
registered by `AuthSweep`) deletes them in every workspace, inside the tenant and at most 500 of each per run:

- sessions that expired or were ended (sign-out, password reset, theft) **more than 7 days ago**, with all their refresh
  tokens (`ON DELETE CASCADE`);
- one-time links that expired or were used more than 7 days ago.

The 7 days leave time to look into a sign-out nobody expected. Nothing changes for the person: an ended session or link
is refused with the same answer whether its row is still there or not. A **live** session keeps all its refresh tokens,
used ones too, because one that comes back is how a theft is noticed; its rows are bounded by the 30-day lifetime.

### Google sign-in

- Authorization Code flow with PKCE, `state` and `nonce`, implemented with `jose` (verifies Google's
  ID token against Google's published keys: issuer, audience, expiry, nonce) instead of Passport: fewer
  moving parts and fully unit-testable.
- Google never creates accounts: it signs in an **existing** user (invited) whose email equals Google's
  **verified** email, linking the Google identity on first use.
- Optional: enabled only when `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REDIRECT_URL` are set.
  `GET /auth/providers` tells the web app whether to show the button.
- The redirect URL points at the **web** origin (`https://app.example.eu/api/v1/auth/google/callback`), which
  proxies `/api` to the API, so the session cookies are set for the site the user is on.

### Abuse protection

- Per-IP rate limits (`@nestjs/throttler`, in memory — one API instance on the free tier) are deliberately
  generous because a whole office may share one IP: sign-in 60/min, refresh 120/min, invitation accept
  20/min, forgot-password 10 per 15 min, reset 20 per 15 min.
- Password guessing is slowed **per email**: 10 failed sign-ins in 15 minutes block that email (even with the
  right password) while colleagues on the same IP are unaffected.
- `TRUST_PROXY` (default on in production) makes the API read the client IP from the hosting proxy.

### Email

- `Mailer` interface, chosen by `MAIL_TRANSPORT`: `log` prints emails including links (development only),
  `memory` keeps them (tests), `disabled` drops them with a content-free warning. A delivering provider
  (EU region) arrives with notifications (step 8). Production refuses `log`/`memory`, so one-time links can
  never reach production logs. Emails are localized (en/de/bg) by the user's or workspace's locale.

### Logging

- Request logs never contain passwords, cookies, tokens or personal data: cookies/authorization headers are
  redacted, and secret query parameters (`token`, `code`, `state`, …) are masked in logged URLs.
- One secret travels in the path of an address, for programs that cannot sign in: the calendar link
  ([ADR 0054](0054-calendar-link.md)). It is masked as well, and the values of path parameters are not logged for any route.

### Secure by default

- A global guard requires authentication on every route; public routes opt out with `@Public()`.

## Consequences

- Login, refresh and token lookups use the system role (cross-tenant by nature); everything after the
  tenant is known runs through `TenantDb`.
- One small session query per authenticated request (fine at this scale; cacheable later).
- New env vars: `JWT_ACCESS_SECRET`, `WEB_APP_URL`, `MAIL_TRANSPORT`, optional `GOOGLE_*`, TTL overrides.
- Web screens (step 6b) use these endpoints; see "Web client" below.

## Web client (step 6b)

- The browser always calls the API on its own origin (`/api/v1`): Vite dev/preview proxies `/api` to the API
  (`VITE_DEV_API_TARGET`), production hosting must do the same (same-site cookies).
- `shared/api/client.ts` is the only code that calls `fetch`: JSON + cookies, standard error body → `ApiError`,
  one shared refresh attempt on `401 UNAUTHENTICATED` (rotating refresh tokens must not race), 65 s timeout,
  and a "server is waking up" notice after 4 s (free-tier cold start).
- Who is signed in lives in TanStack Query (`['auth','me']`). `clearSession` drops all cached user data on
  sign-out/expiry; queries under the `auth` key (sign-in methods) are kept.
- Routes: public pages under `AuthLayout` (`PublicOnly` for login/forgot), everything else under `RequireAuth`.
  The page a visitor wanted is kept in router state and restored after sign-in (`safeRedirectPath` blocks open redirects).
- Error messages are translations keyed by the API error code (`errors:api.<CODE>`; the compiler fails if a code
  has no translation); form validation messages are keys of `errors:validation`.
- One-time links carry the token in the URL, so the page sets `Referrer-Policy: no-referrer`.

## Endpoints (`/api/v1/auth`)

| Method | Path                   | Purpose                                                 |
| ------ | ---------------------- | ------------------------------------------------------- |
| POST   | `/login`               | email + password (+ workspace) → cookies + current user |
| POST   | `/refresh`             | rotate tokens                                           |
| POST   | `/logout`              | revoke session, clear cookies                           |
| GET    | `/me`                  | current user                                            |
| POST   | `/invitations/inspect` | email + workspace name for an invitation token          |
| POST   | `/invitations/accept`  | token + password → active user, signed in               |
| POST   | `/password/forgot`     | email (+ workspace) → 202 always                        |
| POST   | `/password/reset`      | token + new password, revokes all sessions              |
| GET    | `/google/start`        | redirect to Google (optional `workspace`)               |
| GET    | `/google/callback`     | finish Google sign-in, redirect to the web app          |
