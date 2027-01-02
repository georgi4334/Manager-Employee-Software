# ADR 0056 — Who is in, who is away

Status: accepted (2027-01-02) · Phase 6 step 6 · Builds on [ADR 0007](0007-organization.md), [0008](0008-leave.md), [0009](0009-attendance.md), [0011](0011-gdpr-export-erasure.md), [0026](0026-working-hours.md), [0043](0043-workspace-settings.md)

## Context

"Is Mia in the office on Thursday?" is asked in a chat every week. An employee sees only their own attendance and leave, and [ADR 0051](0051-fewer-clicks.md)
shows a number of absent teammates, never a name. People who share their days need one place that says who is where, without telling anybody why
somebody is not there.

## Decisions

### 1. A plan, not attendance

Everybody says where they plan to work: **office, remote or field work**, the places of a check-in (ADR 0009).

- A **usual week** is set once (`usual_week`, one row per person, seven places, `none` = not set) and repeats.
- A **changed day** (`planned_day`, one row per person and date) replaces the usual place on that date only. A change that says the same as the usual week
  is not stored.
- Nobody plans for somebody else. Nothing checks anybody in, and the plan is never compared with attendance, reported or exported for others.

### 2. What a day says

| State                     | When                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `away`                    | approved leave of any type, a public holiday of the person, a day without working hours, before the first or after the last day |
| `office` `remote` `field` | otherwise, the changed day or the usual week                                                                                    |
| `unset`                   | nothing was said                                                                                                                |

**`away` is one word for all reasons, and the server answers nothing else**: no type, no dates of the leave, no "sick", no "part-time". With a half day of leave or
a half holiday the place stays and `half` is true. Leave that still waits is not shown to anybody. The rules are the pure `plannedDay` in contracts.

### 3. Who sees whom

- **My team**: my manager, the active people with the same manager, and my reports.
- **Plus** everybody inside the caller's `attendance.view` scope: a manager's whole team, and everybody for HR and Admin, who see attendance and leave anyway.
- Only **this week and the next four** (`from` is a Monday). There is no way to look back, so nobody can read a history of absences. Changed days of past weeks are deleted by the sweep step `plannedDays`.

No new permission. Reading is `@Authenticated()` and needs `attendance.record` or `attendance.view`, checked in the service; planning needs `attendance.record` and an active employee record.

### 4. Off until a company switches it on

`tenant.team_week_enabled`, **false** by default (`teamWeek` in the workspace settings, audited like the other fields). It changes what colleagues learn about each
other, so the employer decides, with the works council where there is one. While it is off, every route answers `404`, and the tab is hidden.
`GET /auth/me` says whether it is on (`workspace.teamWeek`), so the menu knows. Plans are kept while it is off.

In a very small team people can guess why somebody is away. The app cannot prevent that; it is the second reason for the switch.

### 5. API (`/api/v1/team-week`, module `team-week`)

| Route                  | What                                                                                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /?from&skip&take` | one week: its days, my own row, a page of the others by name, and the count per state and day over all of them (`from` default this week) |
| `PUT /usual`           | my usual week, seven places                                                                                                               |
| `PUT /days/:date`      | my place on one day, `null` = as usual; a date outside the five weeks is `out_of_range`                                                   |

Days are Monday to Friday; Saturday or Sunday is there only when somebody in the answer, or the caller, works then.

### 6. Web

Tab **Who is in** on the Attendance page: week navigation; my week, where tapping a day opens the choice of a place; "My usual week" in a dialog; the team. From `lg` (`xl` in a week with a working weekend) the team
is a table, people by days. On a phone a day is picked and each person has one line, so nothing scrolls sideways. States are written in words, never by colour alone.
There is no dashboard widget: the owner prefers the existing chart of where people work (`chart_work_mode`, from check-ins of the last 12 weeks, ADR 0045).

### 7. Personal data

Ids and places only; no free text. Not audited (a person's own plan) and nobody is notified. The export lists the usual week and the changed days. Leaving and erasure
delete both tables' rows.

## Consequences

- Every read computes the week of all visible people (one query per source, at most seven days), so the counts never depend on what is loaded.
- Once the switch is on, leave that was approved before is visible as "away" too. The hint beside the switch says what colleagues will see.

## Not in this step

Reminders to fill in the week, desk booking, limits on remote days, planning for others, past weeks, marking the planned place at check-in, a calendar layer.
