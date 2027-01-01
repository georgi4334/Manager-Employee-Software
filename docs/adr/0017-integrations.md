# ADR 0017 — Integrations: leave conflicts, attendance versus logged time, reminders

Status: accepted · Phase 2 step 5 · Builds on [ADR 0008](0008-leave.md), [0009](0009-attendance.md), [0013](0013-clients-and-projects.md), [0014](0014-tasks.md), [0015](0015-time-tracker.md), [0004](0004-notifications.md)

## Context

Leave, attendance, projects and time were built as separate modules. Three small connections make them more useful
without turning any of them into a surveillance tool: the person approving leave should see what the absence collides
with, a person (and their approver) should be able to spot days where presence and logged time disagree, and forgotten
check-outs and timers should be reported once. Everything below is **informational**: nothing blocks, nothing is changed
automatically, nothing new is collected.

## Decisions

### 1. Leave-conflict warnings (`GET /leave/requests/:id/conflicts`, permission `leave.approve`)

For the dates of a leave request of the employee, the approver sees:

- **projects the person is staffed on** in that period (assignment overlaps the dates; finished projects are left out),
- **open milestones** of those projects that fall due in the period,
- **open tasks assigned to the person** whose due date falls in the period (reference and date only, never the title).

Scope: the request must be inside the approver's `leave.approve` scope (otherwise `404`). Each part is
filtered to what the caller may see anyway: projects through `project.view`, tasks through `task.view` (`ProjectAccess`).
A manager without project access simply sees no warnings. Warnings never change the decision; the web shows them on
demand in the approvals tab ("Check impact"). No role text, comments or leave type are used.

### 2. Attendance versus logged time (`GET /time/compare?weekStart&employeeId`)

Per day of a week: minutes present (finished attendance records), minutes logged (finished time entries), whether the
day is approved leave, whether an attendance record is still open, and a `flag`: `more_logged` (logged exceeds presence
by more than 30 minutes), `less_logged` (presence exceeds logged by more than 30 minutes) or `none`. Approved leave days,
days with an open record and days with neither number are never flagged (`compareDay`, pure, in contracts).

Who may look: **the person themself** (needs `attendance.view`) and people whose scope covers them for **both**
`time.view` and `attendance.view` (`allowedEmployees`); anybody else gets `404`. It is a mirror for the person and their
approver while reviewing a week, not a monitoring report: there is no list across people, no export, no notification and
no stored result. Daily targets and expected hours belong to Capacity.

### 3. Reminders (time-based, so an external trigger)

Two reminders, each sent **once** per record, to the owner only, as in-app and e-mail notifications (preferences apply):

| Type                  | When                                                       | Params |
| --------------------- | ---------------------------------------------------------- | ------ |
| `attendance.reminder` | an attendance record is still open 12 hours after check-in | date   |
| `time.timer_reminder` | a timer is still running 10 hours after it started         | date   |

"Once" is stored: nullable `reminded_at` on `attendance_record` and `time_entry` (additive migration, compatible with the
previous release); a record is claimed with a conditional update inside the same transaction that publishes the event.

`RemindersService.run(now)` lives with the notification delivery code (the only place besides auth that may use the
system connection; it uses it only to list workspaces, everything else runs through `TenantDb`). It is called

1. from the existing hourly sweep of the outbox worker, **only while the API is active** (as retention), and
2. by an external pinger: `POST /api/v1/internal/reminders/run` with `Authorization: Bearer <REMINDERS_TOKEN>`. The route
   is `@Public()` but answers `404` when `REMINDERS_TOKEN` is not configured and `401` for a wrong token (constant-time
   comparison). A scheduled GitHub Actions workflow (`reminders.yml`, hourly, gated by the repository variable
   `REMINDERS_URL` and the secret `REMINDERS_TOKEN`) is the free pinger; it also wakes a sleeping free-tier API.

The sweep itself knows no feature (ADR 0047). Each module registers its timed work at startup (`onModuleInit`) with
`SweepRegistry.register({ name, run(tx, workspace) })` (`notifications/sweep.ts`):

| Step            | Registered by                  | What it does                                                  |
| --------------- | ------------------------------ | ------------------------------------------------------------- |
| `autoCheckouts` | `AttendanceSweep` (attendance) | closes due auto check-outs at their moment (ADR 0009)         |
| `attendance`    | `AttendanceSweep` (attendance) | the reminder about a record open for 12 hours                 |
| `timers`        | `TimeSweep` (time)             | the reminder about a timer running for 10 hours               |
| `events`        | `CalendarSweep` (calendar)     | event reminders (ADR 0029)                                    |
| `checklists`    | `ChecklistsSweep` (checklists) | reminders of checklist steps due today or tomorrow (ADR 0040) |
| `meetingSeries` | `OneOnOnesSweep` (one-on-ones) | adds the next 12 weeks of every 1:1 series (ADR 0052)         |
| `meetings`      | `OneOnOnesSweep` (one-on-ones) | the reminder the day before a 1:1 (ADR 0052)                  |
| `signIns`       | `AuthSweep` (auth)             | deletes ended sign-ins and one-time links (ADR 0002)          |

- For every workspace the sweep runs the steps in the order they were registered, **each in a transaction of its own**
  (RLS applies; update, 2026-12-30: one transaction for all of them let a single failing step undo the others every
  hour). A module that wants an order between its own steps registers them in that order, but a step must not rely on an
  earlier one having worked: attendance closes auto check-outs before it reminds about open records, and the reminder
  itself leaves out records whose auto check-out is due, so one that closes by itself is never reported.
- A step gets the workspace's `tenantId`, `now`, `zone()` and `queue(type, params)`. `queue` validates the event like
  `OutboxService` and inserts it in the same transaction (the sweep cannot use `OutboxService`, see above).
- A step's count appears under its name in the stats and in the hook's answer, which therefore still lists
  `attendance`, `timers`, `events`, `checklists`, `autoCheckouts` and `signIns`, and now `meetingSeries` and `meetings`. Names are one camelCase word
  and unique.
- Work that does not fit one workspace's transaction is a **job** (`SweepRegistry.registerJob({ name, run(now) })`):
  it runs once per sweep, after the steps of every workspace, with its own connections and transactions, and keeps its
  own pace. The jobs are `erased`, the automatic erasure of former employees (`RetentionSweep` in privacy,
  ADR 0027), which lists the workspaces itself, checks each once a day and erases every person in a transaction of its
  own, and `backups`, the daily encrypted backup of the whole database (`BackupSweep` in backup, ADR 0048). Steps and jobs share one set of names; a failing job is logged and counts `0`, the rest of the sweep stands.
- A failing step is logged with its name and workspace, rolled back alone and counts `0` there; the other steps and
  workspaces go on, and the next sweep makes up for it.
- When the sweep did anything, the worker goes round once more to deliver what it queued.

Notification params carry the date only. The e-mail never carries details (ADR 0004).

### 4. Web

Leave approvals: "Check impact" per pending request, a full-width row that opens in place into one block each
for teammates who are away on those days ([ADR 0051](0051-fewer-clicks.md)), projects (share of time as a bar and in words), milestones and tasks due (date on the right), with counts. My time: "Compare with attendance" under the week (hidden
without `attendance.view`), in the approvals detail of a timesheet merged into the row of each day (ADR 0015). Notification texts and settings entries
for the two reminders in en/de/bg.

### 5. Out of scope

Blocking approvals, a limit on how many of a team may be away at once, automatic corrections, reminder
digests, push notifications, configurable thresholds (constants for now), daily targets and expected hours (Capacity).

## Consequences

- The external pinger is the first piece of scheduled infrastructure; its secret is a new deployment setting
  (`REMINDERS_TOKEN`, documented in the runbook and `render.yaml`).
- Erasure and export are unaffected: `reminded_at` is a timestamp on records that are already exported or erased.
