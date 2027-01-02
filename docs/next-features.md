# Next features

What comes after [Phase 6 of the roadmap](roadmap.md), written so that a new Claude session can start from it, also from a phone.
Updated 2027-01-02. This is a starting point, **not a finished design**: every feature still gets its plan and its ADR before any code.

| #   | Feature                                 | State                            | Size   |
| --- | --------------------------------------- | -------------------------------- | ------ |
| 1   | [Calendar link](#1-calendar-link)       | chosen, questions open           | Medium |
| 2   | [Simple requests](#2-simple-requests)   | chosen, questions open           | Medium |
| –   | [More ideas](#more-ideas)               | ideas only, nothing decided      | –      |
| –   | [Small open points](#small-open-points) | can be done between two features | Small  |

Suggested order: 1, then 2. The calendar link needs one table and one small screen; simple requests are a whole new page.

## Start from a phone

1. Open a new Claude Code session for this repository and choose the branch **`dev`**. What is not merged yet is only there.
2. Copy one of these texts:

   > Read CLAUDE.md and docs/next-features.md. Plan feature 1, "Calendar link". Ask me the open questions first, then show me the plan. Write no code before I approve it.

   > Read CLAUDE.md and docs/next-features.md. Plan feature 2, "Simple requests". Ask me the open questions first, then show me the plan. Write no code before I approve it.

   > Read CLAUDE.md and docs/next-features.md. Do the first of the small open points and show me the result before you commit.

3. Say "commit and push to dev" when you like the result, and "open the PR from dev to main" when it should go further.

### For the session that reads this

- Commit and push only when the owner asks. Never push to `main`; the owner merges.
- Write to the owner in short, simple English. Questions come with a recommended answer.
- Look and feel: little text, dialogs for creating and deleting, pills, nothing that scrolls sideways on a phone, cards that do not
  move or grow on hover.
- The next free number for an ADR is the highest in `docs/adr` plus one.
- Set up: Node from `.nvmrc`, `pnpm install`, `pnpm --filter @intime/contracts build`. The database tests need PostgreSQL 16 and
  `TEST_DATABASE_URL`; without it they are **skipped, not passed**. Say so, and wait for the workflow `Dev`, which runs them after a push to `dev`.
- The browser tests (`e2e/`) run on GitHub only for a pull request. If they cannot run in the session, say so before the PR is opened.
- When a feature is finished, mark it in the roadmap and take it out of this file.

## 1. Calendar link

**What gets easier:** people see their InTime calendar in Google Calendar, Outlook or on their phone, without opening InTime.

**How it works**

- In the calendar, "Connect your calendar" creates a private address. The person pastes it into Google, Outlook or Apple once.
- One direction only: InTime shows there, nothing comes back. Changes are made in InTime.
- "New address" replaces the old one at once, "Disconnect" ends it.
- The other calendar decides when it looks for news. That can take hours, and the page says so.

**What is in it, and who sees what**

- Exactly what the person sees in the InTime calendar: own events, invitations not declined, team and company events, own approved
  leave, 1:1s. Never more than their rights allow at that moment.
- Leave says "Leave" and never the type. A 1:1 never contains agenda, notes or action items, as in [ADR 0052](adr/0052-one-on-ones-in-the-calendar.md).
- The titles are copied to Google, Microsoft or Apple. The person is told this before the address is created.

**What exists already:** the expanded series (`occurrencesIn` in contracts), the rules for who sees an event (`CalendarService`), the
calendar answer of the 1:1s, random tokens and their hashes (`modules/auth/crypto.ts`).

**What to watch**

- **Security critical.** Whoever has the address can read the calendar, so this needs its own section in the ADR: our rule is that
  tokens live in cookies only. Here the token is for this one thing, read only, long and random, stored as a hash, shown once.
- The route is `@Public()` and finds the workspace by the token. It answers `404` for everything unknown, and for a disabled account.
- The token is part of the path. `redactUrl` hides only values after the "?", so today the log would contain it. Change that first, and
  check the error alerts too.
- Expand a series instead of sending its rule: a monthly event on the 31st moves to the last day in InTime, other calendars skip it.
- Text in the file must be escaped (commas, line breaks), or a title could add entries of its own.
- On the free plan the API sleeps. Try whether Google and Outlook wait long enough for it.
- New table: row level security, export (that a link exists, never the address), erasure, deactivation, isolation test.

**Questions for the owner**

1. Which parts are in the link? Recommended: events, own leave and 1:1s, each with a switch; public holidays not, as other calendars have them.
2. What does a 1:1 say? Recommended: "1:1" and the name of the other person, with a note before connecting.
3. May the administrator switch it off for the whole company? Recommended: yes, on by default.

**Not included:** reading Google or Outlook calendars, answering invitations from there, a link for a team or for the company.

## 2. Simple requests

**What gets easier:** "I need a monitor", "please give me access", "I need a certificate of employment" are asked and answered in one
place, not by e-mail and in the corridor.

**How it works**

- An employee picks a kind, writes a line or two and sends it. Later they see where it is: waiting, approved, done or declined.
- HR keeps the list of kinds. Each kind says who takes care of it: the person's manager, HR, or a named person.
- Whoever takes care of it sees it in "Waiting for me", approves or declines with a short answer, and marks it as done.
- As long as nobody has decided, the person can take the request back.

**Who sees what**

- The person who asked and the people who take care of it. Everybody else gets "not found", like everywhere in the app.
- Nobody decides their own request, not even HR or Admin. This is the rule we have for leave.
- Notifications carry an id only. A certificate for a bank loan is nobody else's business, so not even the kind is named.

**What exists already:** the pattern of leave requests (ask, decide, take back), the HR group and the steps of checklists
([ADR 0040](adr/0040-onboarding-checklists.md)), "Waiting for me" ([ADR 0038](adr/0038-waiting-for-me.md)), and the catalog dialog of
the skills page for the kinds.

**What to watch**

- A new module: `modules.mjs`, `tables.mjs`, new permissions (ask, take care of, manage the kinds), audit actions, a menu entry, the
  command palette, e2e page list, demo data, all texts in en, de and bg.
- Two people may decide at the same moment: only the first one counts.
- When somebody leaves, their open requests end, and what they had to take care of goes to HR.
- Personal data: export, erasure, and how long finished requests are kept.
- No files: there is no file storage yet. A certificate is handed over outside of InTime.

**Questions for the owner**

1. Which kinds are there at the start? Recommended: equipment, access and certificate, and HR can add more.
2. One step or two? Recommended: one. Whoever takes care of it decides and does it. "First the manager, then IT" can come later.
3. Can people talk about a request? Recommended: one answer when it is decided, no conversation. The comments of tasks are only for tasks.

**Not included:** expenses and money, a list of all devices, files, several approvals in a row.

## More ideas

Collected on 2027-01-01, most useful first. Nothing here is decided.

| Idea                   | What gets easier                                                                                        | Size   | Good to know                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------ |
| Who is in, who is away | Everybody marks office or remote for the week and sees their team.                                      | Medium | Colleagues see "away" and never why. Today an employee sees only their own attendance and leave. |
| Stand-in while away    | A manager names a deputy, so leave requests and hours do not wait.                                      | Medium | Touches permissions: temporary, ends by itself, in the audit log. Security critical.             |
| Company news           | HR writes once and everybody sees it on the dashboard. Important posts have an "I have read it" button. | Medium | Who has read it is personal data: counts for HR, names only where needed.                        |
| Morning summary        | One e-mail a day says how much is due and waiting.                                                      | Medium | Numbers only, never names or titles. Off by default. Needs the hourly job and real e-mail.       |
| Documents              | Contracts, company rules and receipts are kept in the app.                                              | Large  | Needs file storage in the EU, a check of uploaded files and rules for how long they are kept.    |

## Small open points

1. **Long names in Attendance › Team, on a phone.** In the list of days the name is squeezed into a narrow column and can run into the hours.
   Put the hours on a line of their own when there is not enough room (`features/attendance/components/day-card.tsx`), and check at 375px in German.
2. **The first real release.** Step 6 of [ADR 0050](adr/0050-safer-releases.md). It starts with the owner, who creates the accounts
   (Neon, Render, Cloudflare, Resend) with the [runbook](deployment.md). Passwords and keys never go into a chat.
