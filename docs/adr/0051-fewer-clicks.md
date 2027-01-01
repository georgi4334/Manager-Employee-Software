# ADR 0051 — Fewer clicks every day

Status: accepted (2027-01-01) · Phase 6 step 1 · Builds on [ADR 0008](0008-leave.md), [0009](0009-attendance.md), [0015](0015-time-tracker.md), [0017](0017-integrations.md), [0049](0049-frontend-architecture.md)

## Context

Three things people do every day, or every time they plan leave, take more steps than they should:

- **Checking in and the timer live on their own pages.** No other page has a button for them. On a phone, checking in is
  three to five taps (More, Attendance, maybe the place, Check in).
- **The same hours are typed again and again** by everybody whose days look alike.
- **Nobody sees who else is away** while asking for leave. The person who approves can look it up in the Team tab, by hand.

None of this needs new data: the requests exist. So this step has **no migration, no new permission and no new route**.

## Decisions

### 1. Working time in the header

A pill in the header of every page, between the search and the bell, opens a small panel (the same kind as the bell's:
not modal, closed by Escape, a tap outside, navigation and when the focus leaves it; both use `useHeaderPanel`).

| State                                | Pill                                     | Panel                                                          |
| ------------------------------------ | ---------------------------------------- | -------------------------------------------------------------- |
| not checked in                       | "Check in" (below 1024px the clock icon) | one button per place: Office, Remote, Field work               |
| checked in                           | a dot and today's hours, `4:12`          | since when and where, today's hours, Check out                 |
| a check-in of an earlier day is open | a warning dot and that weekday, `Wed`    | since when, in words, Check out (the server's rule may refuse) |
| timer not running                    |                                          | the last three projects or tasks as one-tap starts, and a link |
| timer running                        | a small timer icon beside the hours      | project, task, running time, Stop                              |

- **Two taps to check in, not one.** The place is part of the record, and an employee cannot delete a check-in
  (ADR 0009), so a stray tap in the header must not create one. Check in and Check out take the same place in the panel,
  so after every change its buttons ignore taps for a moment: a double tap must not undo what the first one did.
- **Nothing new is asked or stored.** The panel uses `GET /attendance/status`, `POST /attendance/check-in|check-out`,
  `GET /time/timer`, `POST /time/timer/start|stop` and `GET /time/week` with their own rights. The attendance part needs
  `attendance.record` and the timer part `time.log`; a part the server refuses because there is no employee record is
  left out, and without both there is no pill. Both are read again when the page comes back to the front.
- **The hours move on once a minute while the page is in front** (`useMinute`), because the pill stays on screen all day.
  The Attendance page and the dashboard card use the same clock, which replaces "counted up to the moment of looking"
  (ADR 0009): a total that stands still under a pill that moves on would look like a mistake.
- **The last three projects or tasks** come from the finished entries of this week and, if that gives fewer than three, of
  the week before (`recentTargets`, pure). A project that was finished since is refused by the server and the panel says so.
- **What follows a check-out belongs to the shell now.** Dropping "Remind me at …" and reading the status again when a
  record checks itself out used to live on the Today tab. They moved to the header (`useClockSync`), so a check-out on any
  page also cancels the reminder. All tabs share the reminder but each has its own status, so a tab whose status is older
  than the reminder reads it again before it cancels anything.
- **The header never cuts anything off.** Beside the side menu a tablet leaves it about 500px: the search gives way first,
  its key caps show from 1024px. Below that width this panel and the bell's hang from the group of buttons, not from their own button: there they would open under the side menu. `08-layout.spec.ts` checks 768 and 1024px in all languages, and both panels at 768px.

### 2. The same hours as the last working day

My time offers "Same as Monday (7:30 h)" for the picked day.

- Only for an **empty working day** (Monday to Friday) that is not in the future, in a week that is not locked. The source
  is the last earlier day with finished entries in the same week or the week before (`lastLoggedDay`, pure).
- Copied: project, task, duration, billable. **Not the note**, which describes the other day. Copies are ordinary manual
  entries; the week is still submitted and approved as before.
- The browser sends the existing `POST /time/entries` one after another, like the skill catalog (ADR 0022). Each one passes
  the rules for a new entry; what is refused (a finished project) is named and the others stay. A toast offers **Undo**,
  which deletes exactly the entries just added. When that fails, a message names the day and offers Undo again, whatever
  day is on screen by then.

### 3. Who else is away

- **Teammates** are the active people with the same manager. Without a manager there is no team and nothing is shown.
- **Fewer than three teammates: no number** (`LEAVE_TEAM_MIN`). With one teammate, asking day by day would read out that
  person's whole approved leave, sick days included; with two, "2 of 2" still names both.
- **For the person asking**, `POST /leave/requests/preview` also answers `team: { size, away }`: how many teammates have
  **approved** leave on at least one of the counted days (half days count). A number only: no names, no type, no dates.
  `leave.view` stays `own` for employees. Requests that still wait are left out, since nobody but the approver should
  learn of them.
- **For the person who approves**, `GET /leave/requests/:id/conflicts` also answers `away`: the teammates of the person
  asking with approved or waiting leave that overlaps the dates, with name, dates and whether it still waits. Only people
  inside the caller's `leave.view` scope are listed, and never the type of leave. "Check project impact" is now "Check
  impact", because it is no longer only about projects.
- Information only, like everything in ADR 0017: nothing blocks, warns or changes a decision.

## Consequences

- Every page reads two more small answers when the app opens. They are shared with the Attendance page, My time and the
  dashboard through the same query keys.
- Small teams see nothing while asking for leave. The person who approves still sees names and dates there.
- When everybody in a larger team is away ("3 of 3"), the number names them all. That is accepted: it is rare, and neither
  the reason nor the type is part of it.
- Nothing to export or erase: nothing new is stored.

## Not in this step

Checking in with a single tap, copying whole weeks, names of absent colleagues for employees, a limit on how many may be
away at once, changes to the phone's bottom bar or the dashboard cards.
