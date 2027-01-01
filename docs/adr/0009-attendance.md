# ADR 0009 — Attendance (manual check-in/out, history, team presence)

Status: accepted · Phase 1 step 4 · Builds on [ADR 0003](0003-roles-and-permissions.md), [0007](0007-organization.md), [0008](0008-leave.md)

## Context

People record when they work and from where (office, remote, field). It is **self-reported and manual**: no
monitoring, no location, no IP address, no device data (works-council friendly, GDPR data minimisation).
Managers see their people's records, HR everybody's; corrections are possible but visible to the person concerned.

## Decisions

### 1. Data model (`attendance_record`, tenant-scoped, RLS)

`employee_id`, `work_date` (date in the workspace time zone at check-in), `check_in_at`, `check_out_at` (null while
open), `mode` (`office/remote/field`), `note` (≤ 200 characters, optional), `source` (`clock` = check-in/out
buttons, `entry` = typed in afterwards, `correction` = changed by somebody else), timestamps.

Rules the database enforces (not only the application):

- **One open record** per employee (partial unique index on records without a check-out).
- **No overlaps** between the records of one employee (exclusion constraint on the time range, open records
  extend to infinity).
- Check-out after check-in, **at most 16 hours** per record; records never span more than that, a night shift
  is two records. Manually entered records lie within one calendar day.

### 2. Who may do what (`/api/v1/attendance`)

| Action                             | Permission           | Rules                                                                                                                                                  |
| ---------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /check-in` `{ mode, note? }` | `attendance.record`  | the server clock decides the time; refused while a record is open (`CONFLICT`, field `open`)                                                           |
| `POST /check-out` `{ at? }`        | `attendance.record`  | closes the own open record now, or at `at` (after the check-in, not in the future); refused if it would exceed 16 h                                    |
| `POST /records` (type in a day)    | `attendance.record`  | `attendance.correct` covering the person (update below); yourself: today and the last 7 days only, never older days                                    |
| `PATCH/DELETE /records/:id`        | `attendance.correct` | `attendance.correct` covering the owner; your own only for the last 7 days — **never your own old records** (ask your manager/HR, like leave approval) |
| `GET /records`                     | `attendance.view`    | only people inside the scope, date range of at most 93 days, paged                                                                                     |
| `GET /status`                      | `attendance.record`  | the own open record, today's records and total                                                                                                         |
| `GET /today`                       | `attendance.view`    | presence of the people inside the scope: working (mode, since), done, on approved leave, not recorded                                                  |

Times are typed as `HH:MM` in the **workspace time zone** and stored as instants; the API answers with both the
instants and the local `date`/`HH:MM`, so the client never converts time zones. Daylight-saving gaps and
overlaps are resolved deterministically (the first matching instant).

### 3. Transparency and privacy

- A change by somebody else (create, edit, delete) **notifies the person** (`attendance.corrected`: date and kind
  only) and is audited with ids and the action, never times or notes.
- No attendance data in notification emails (only the usual notice and link).
- Self check-in/out is not audited separately: the record with `source = clock` is the log.
- Retention (automatic purging after the legal period) and employee data export/erasure are part of the Phase 1
  hardening step; attendance records are included there.

### 4. Web

"Attendance" entry with tabs: **Today** (check in with a mode, check out, today's records and total, a form to
type in a missed period), **History** (own records by week with daily totals, edit/delete within the 7 day window),
**Team** (presence today, and records of people in scope for a period; HR/managers can add, edit, delete).
All strings en/de/bg, 375 px first.

## Consequences

- Leave and attendance meet in the presence view (approved leave today). Comparing attendance with logged hours
  and "missed check-out" reminders arrive in Phase 2 (time tracking, ADR later); reminders need an external pinger.
- Export for payroll is the approved-hours CSV of Phase 2, not an attendance export (`attendance.export` stays
  in the catalog without a route until then).

## Not in this step

Shift schedules and overtime rules, geofencing or any automatic check-in, break tracking (use several records),
night-shift records across midnight in one entry, attendance export, retention job.

## Update: day view, progress and sorting

- The Today, History and Team lists show **days**, not loose records: records are grouped per person
  and date (`groupAttendanceDays` in contracts), each day with its total, an 8-hour progress line and
  its records inside. Who-is-in-today cards show the same line.
- The day's level is the pure `attendanceDayLevel` (contracts, unit-tested), measured against
  `attendanceTarget(date)`: 8 h Monday to Friday (`WORKDAY_MINUTES`), **0 on a weekend**.
  `short` below target − 1 h (under 7 h, red), `almost` up to the target (amber), `complete` up to
  15 minutes over (green), `over` beyond that (red, "Overtime"), and `in_progress` (orange) while a
  record is open, so a running day is never called short. On a weekend any recorded time beyond
  15 minutes is overtime and the line says "Day off". Purely informational, like ADR 0017/0026:
  nothing is blocked, stored or reported; the level is always written in words with an icon.
- Per-person working hours (ADR 0026) and holidays are not applied here yet (the attendance responses
  do not carry them); the line uses the standard day.
- Sorting is client-side over the loaded period (`sortAttendanceDays`: newest, oldest, most, fewest
  hours, needs attention first, name; `sortPresence`: working first, name, most, fewest).

## Update: plain employees only check in and out

Employees could type in, change and delete their own records of the last 7 days, so the clock was only as reliable as
whatever they typed afterwards. Now typing in a period, changing and deleting a record **always need `attendance.correct`
covering the owner** (Manager: their team, HR and Admin: everybody; any scope covers yourself). A person without it only
checks in and out; their manager or HR fixes a forgotten check-out. Correctors keep the old limit for their own records:
the last 7 days, never older ones. `canEdit` follows the same rule, so the Edit/Delete buttons and "Add a period" are
hidden for plain employees (cosmetic; the server refuses with `FORBIDDEN`). Checking out is unchanged and needs only
`attendance.record`.

## Update: the open record counts up when looked at

`GET /attendance/status` counts finished records only (`minutes`), so "Recorded today" and the ribbon stood still while
someone was checked in. The web app now adds the open part itself (`liveMinutes` in `features/attendance/live.ts`: from
the check-in to the moment of looking, capped at 16 h, only for a record that started today). "The moment of looking" is
`useViewedAt` (`shared/lib/use-viewed-at.ts`): when the page opens and when it comes back to the front (tab shown again,
window focused); **no timer runs in between**. The status query also re-reads on window focus, so changes made elsewhere
show up then. The dashboard attendance card uses the same. "Add a period" sits next to the "Today's records" heading and
opens the form right under it; on the Team tab "Add a record for someone" sits next to the "Records" heading the same way.

## Update: the total moves on, and the header has it too

Since [ADR 0051](0051-fewer-clicks.md) the header of every page shows today's hours and checks in and out. The pill, the
Today tab and the dashboard card count with `useMinute` (`hooks/use-minute.ts`): a step with every full minute since the
check-in while the page is in front, and at once when it comes back. This replaces "no timer runs in between" above.
Dropping "Remind me at …" after a check-out and reading the status again after an automatic one are in `useClockSync`,
called by the header, so they work on every page.

## Update: History a page of days at a time

A long period (up to 93 days, and the Team tab later) could not stay a single list of up to 200 records sorted in the
browser: sorting and the totals were only right for what had been loaded. Now `GET /attendance/days`
(`attendance.view`, query `dayQuerySchema`: `employeeId?`, `from`, `to`, `sort` of `ATTENDANCE_SORTS`, `skip` 0–10000,
`take` 1–50, default 10) does the grouping and sorting on the server over the whole period and returns one page of
**days** (`attendanceDayPageSchema`: `items`, `total` days, `skip`, `take`) plus a `summary` of the whole period
(`summarizeAttendanceDays`: minutes, days, days per level). Visibility is the same as the records list (shared
`periodWhere`: range check, `allowedEmployees`, an `employeeId` out of scope is an empty page). Paging is over days, not
records, so a split day is never cut in two; the period is still read whole (at most 5000 records, else
`VALIDATION_FAILED` `too_many`), which is cheap for 93 days and keeps the summary exact.

The History tab shows a period summary card (recorded total, number of days, the average finished day, a bar of days
by status as decoration, one tile per status with its count in words) and loads ten days at a time with
`useInfiniteQuery`: the next page comes when the end of the list nears the screen (`useLoadMore`,
`IntersectionObserver`) and from a visible "Load more days" button (keyboard, screen readers, no observer), with
skeleton cards and "Loading more days…" while it loads, "10 of 23 days shown" under the button and "All 23 days
shown" at the end. A failed page keeps the days already shown and shows the error. Changing the sort or period keeps
the current days until the new first page arrives. The Team tab pages its person-days the same way (no `employeeId`:
everybody in the caller's scope; the shared `PagedDays` renders both lists). `GET /attendance/records` stays for other
clients and is no longer read by the web app.

## Update: one hue per status

In the period summary, "Almost there" (amber), "Overtime" (red like "Short") and "In progress" (orange, the brand)
looked alike. Each level now has its own hue everywhere it is drawn (day bars, pills, the status bar, the summary
tiles): in progress **blue** (`info`), short red (`danger`), almost amber (`warning`), complete green (`success`),
overtime **violet** (new token pair `--overtime` / `--overtime-foreground`: `#6d28d9` on white 7.1:1, `#a78bfa` on the
dark surfaces 5.8:1 or more; a `BarTone` `overtime`). The summary tiles show the icon in a circle filled with the
status colour. Colour still never carries the meaning alone: the level is written in words with its own icon.

## Update: a reminder when the 8 hours are done

While checked in on a working day, the Today card offers **"Remind me at 16:48"**: the moment today's total reaches the
target with the open record running (`targetReachedAt` in `features/attendance/live.ts`, pure: check-in instant plus
what is left of the target; shown on the workspace clock as start time plus what is left; nothing on a day off, once
reached, or past midnight). Chosen over a server notification because the reminder sweep runs hourly (ADR 0017), so a
server reminder could be up to an hour late; this one is on time but **only while InTime is open in a tab**.

- **Browser only, nothing stored on the server**: the choice (record id, instant, `HH:MM`) is kept in `localStorage`
  (`intime.workdayReminder`, `reminder-store.ts`), so every tab watches it and a reload keeps it; other tabs follow
  changes through the `storage` event. It belongs to one open record: checking out (here or elsewhere, seen on the
  next status read), or a different open record, drops it; typed-in or changed records move it.
- `WorkdayReminderWatcher` in the app shell sets **one timeout** to the moment (plus a check when the tab comes back to
  the front, since background tabs may fire late). Found more than 30 minutes late (the app was closed) it is
  dropped, not shown. When it goes off: a system notification if the person allowed them (asked once, from the click
  that sets it; `tag` so several tabs show one; no personal data in it), and always an in-app message (`role="alert"`,
  stays until dismissed, link to Attendance). The card says which of the two will come.
- Informational like the rest of attendance: it never checks anyone out.

## Update: reminder lead time and auto check-out

**Lead time.** The reminder can go off when the 8 hours are done or 10, 15, 30 or a custom 1–240 minutes before
(`LEAD_CHOICES`, `MAX_LEAD` in `reminder-store.ts`). The last choice is kept in the browser
(`intime.workdayReminderLead`); the stored reminder carries its `lead`, and its texts say "Your 8 hours are done in 10
minutes" / "Your 8 hours end at 16:00". A lead whose moment has already passed cannot be set. Still browser only.

**Auto check-out** is a server feature, because a browser cannot close a record while InTime is closed:

- `attendance_record.auto_checkout_at` (nullable, migration `attendance_auto_checkout`, expand only; CHECK: after the
  check-in and within 16 hours; a partial index on open records with a moment). Set through
  `PUT /attendance/auto-checkout` `{ enabled }` (`attendance.record`, own open record only, answers the status):
  the moment is `autoCheckoutAt` (contracts, pure): check-in + (target − finished minutes of the day). Refused with
  `CONFLICT` `field: open` (nothing open) or `VALIDATION_FAILED` on `enabled`: `not_today` (opened on an earlier
  day), `day_off` (no target), `target_reached`.
- **Exact, however late it is processed**: `settleAutoCheckouts` closes due records **at their moment** (conditional
  update, so a race with a check-out is harmless). It runs before the own status, check-in and check-out, before the
  lists, days and presence, and in the hourly sweep as the step `autoCheckouts`, which `AttendanceSweep` registers
  (ADR 0017) before its reminder about open records (`attendance`), so a record is closed even when nobody looks and
  is never reported as a forgotten check-out. The reminder also leaves out records whose moment has passed, in case
  closing them failed in that sweep (each step has its own transaction).
- Checking out by hand clears the moment; records typed in, changed or deleted for the person move it
  (`realignAutoCheckout`, dropped once the target is reached). An auto-closed record keeps the moment
  (`check_out_at = auto_checkout_at`); the record stays `source = clock` and nothing is audited (the person's own choice);
  the owner is told once (`attendance.auto_checked_out`: the day and the time, in-app by default, email off by default). The status carries `autoCheckout { at, time }`; the web stops "Recorded today" at it and reads
  the status again once the moment has passed. The data export lists `autoCheckoutAt`; erasure keeps attendance times as
  before.
- The target is the standard day (8 h Monday to Friday, `attendanceTarget`), like the rest of this ADR.

Web: one "Reminder and check-out" button on the Today card while checked in (`EndOfDay` in `WorkdayReminder.tsx`)
says what is set ("Reminder at 15:50 · Checks out at 16:00") and opens an "End of the day" dialog (shared `Modal`) with
the reminder choice and the "Check out automatically at 16:00" switch (`role="switch"`, hint that it works with InTime
closed). A set reminder follows record changes whether the dialog is open or not.

## Update: who is in today, a page at a time

The Team tab's "Today" cards loaded every person in scope at once (up to 1000). They now page like the day lists:
`GET /attendance/today/people` (`attendance.view`, `presenceQuerySchema`: `sort` of `PRESENCE_SORTS`, default
`status`, `skip` 0–10000, `take` 1–50, default 10) builds the same list as `GET /attendance/today`, sorts it on the
server (`sortPresence`) and returns `presencePageSchema`: one page of cards, `total`, and `counts` per state over
everybody in scope (`countPresence`). `GET /attendance/today` stays whole for the dashboard and for the "Add a record
for someone" picker, which reads it only while the form is open. The web loads ten cards at a time (`PresenceSection`
in `PresenceCards.tsx`: `useLoadMore` near the end, a "Load more people" button, skeletons, "10 of 12 people shown").

The cards were redesigned for visibility: a coloured ring around the initials per state (working blue,
done green, on leave light blue, not recorded neutral), the mode with its icon and the start time, the recorded hours in
large type with "of 8 h 0 min" and the share in percent coloured by level, the 8-hour bar, and what is left or over in
words with the level pill. Leave and not-recorded cards say so in words instead of an empty bar. The counts row above
the cards ("3 Working · 9 Not recorded") covers everybody, not only the loaded cards.
