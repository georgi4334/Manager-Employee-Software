# ADR 0052 — 1:1 meetings in the calendar

Status: accepted (2027-01-01) · Phase 6 step 2 · Builds on [ADR 0010](0010-calendar.md), [0017](0017-integrations.md), [0020](0020-one-on-ones.md), [0028](0028-calendar-advanced.md), [0029](0029-event-reminders.md), [0047](0047-module-boundaries.md)

## Context

1:1 meetings (ADR 0020) live on a page of their own. The calendar does not show them, "Find a time" treats their hours as
free, a regular 1:1 is scheduled by hand every time, and nobody is reminded. ADR 0020 left this for later on purpose.

## Decisions

### 1. The calendar shows them as a read-only layer

- `GET /one-on-ones/calendar?from&to` (`one_on_one.manage`, at most 93 days) answers the caller's own meetings that are not
  cancelled: id, the other person, local start and end, status and how often it repeats. **Never the agenda, notes or
  action items.** An account without an employee record gets an empty list, not an error: the calendar still works for it.
- The web page merges them like leave (ADR 0010). Nothing is copied into `calendar_event`, so the rule "only the two people
  see it" stays in one place. The new layer has its own switch and its own colour (`--meeting`).
- A click opens the calendar's dialog with the details and a link to the meeting. Everything else happens there.
- "Find a time" counts a 1:1 that is not cancelled as busy. As always, it answers slots only, never why somebody is busy.

### 2. A series creates ordinary meetings, ahead of time

- Repeating is **every 1, 2 or 4 weeks**, on the weekday and at the time of the first meeting, until somebody ends it. The
  calendar's full rule set (ADR 0028) would be more fields than a regular talk needs.
- `one_on_one_series` holds the two people, the interval, start date, local time, length and `ended_on`. Its meetings are
  **rows of `one_on_one`**, created for the next **12 weeks** (`ONE_ON_ONE_AHEAD_DAYS`). Calendar events are expanded when
  read; here each meeting needs its own agenda, notes and action items before it takes place, so it has to exist.
- A meeting remembers its series and the date the series planned it for (`series_id`, `series_date`, unique together). A
  meeting that was moved or cancelled keeps that date, so the same date is never created twice.
- The sweep step `meetingSeries` adds what is missing. After a long pause it starts from now: no meeting is created in the
  past, where it would count as held. The clock time stays the same across daylight saving; a time that the clocks skip
  on one day is an hour later on that day.
- Two people have **at most one open series** (partial unique index, `CONFLICT` `field: series`). One with nothing planned
  any more, because every meeting was cancelled on its own, ends when they schedule a new one: nobody could end it by hand.
- A series keeps its **clock time when the workspace gets a new time zone** (ADR 0043): its planned meetings move to the same
  time in the new zone (hook `timeZoneChanged` of `WorkspaceLifecycle`). Single meetings, held ones and those moved by hand
  keep their moment, like everything else that is stored.
- The agenda typed while scheduling belongs to the first meeting.

### 3. Only this one, or this and all later ones

`PATCH /one-on-ones/:id?mode=this|following` (`this` by default). `following` takes a new time or length, or cancelling, and
only for a planned meeting of a series (`not_recurring`, `following_time_only`). Notes always belong to one meeting.

- **Moving** ends the old series the day before and starts a new one, as in ADR 0028. **Only what was changed applies** to the
  later meetings, also to those moved by hand before: with a new date the series goes on from that day, with a new time
  they take that time, with a new length that length. So a chosen meeting that had been moved on its own does not pass its
  other weekday on when only the time changes. Notes and action items stay with them. Cancelled ones stay cancelled.
- A series cannot move to a day that has passed (`series_in_past`): every meeting before today would count as held. A later
  one whose own day has passed stays where it is for the same reason.
- **Cancelling** ends the series. The chosen meeting is cancelled. Later ones without agenda, notes and action items are
  deleted, the others are kept as cancelled: a dozen empty "Cancelled" cards would help nobody, and nothing that
  somebody wrote disappears.
- The other person gets **one** notification, whatever the number of meetings.
- Both lock the series row first, as the sweep step does, so nobody adds a meeting to a series that is just ending. If the
  chosen meeting has moved or was cancelled meanwhile, the answer is `CONFLICT` `field: changed`.
- Meetings are **locked before anybody looks whether they are empty**, so notes or an action item being saved at that moment
  are seen and kept. Who saves a moment later gets "not found" or "cancelled".

### 4. A past meeting counts as held

- A planned meeting counts as **held from the next day on** (`oneOnOneStatus`, pure, workspace time zone). It is computed,
  not stored. On its own day it stays in "Upcoming", because that is when the notes are written. "Mark as done" remains for
  a meeting that took place earlier. One that did not take place can still be cancelled; nobody is notified about the past.
- "Upcoming" shows only the **next** meeting of a series. The later ones are in the calendar.
- When somebody leaves or gets a new manager, only meetings that are **still ahead** are cancelled. Before, past ones that
  nobody had marked were cancelled too, although they had taken place.

### 5. Leaving and a new manager end a series

- `EmployeeLifecycle` gets a hook `managerChanged`, called by `OrganizationService.assign`. The rule of ADR 0020 moves from
  there to this module, which owns the table. The next planned meeting is cancelled, later ones follow the rule above.
- The sweep step checks the same before it adds anything, so a series whose people no longer fit ends there at the latest.

### 6. Reminder the day before

- `one_on_one.reminder` (meeting id and date) goes to **both** people 24 hours before the meeting, by the clock; if that is a
  Saturday or Sunday, on the Friday before (`oneOnOneReminderDate`, pure). The sweep step `meetings` claims each meeting once
  (`reminded_at`). Only active people with an account are told.
- There is no setting per meeting: each person can switch the type off in the notification settings.
- A meeting scheduled or moved after that moment gets no reminder: the other person has just been notified.

### 7. Open from last time

- The detail of a meeting that is not over also answers `fromBefore`: the open action items of **earlier meetings of the same
  two people**, newest first, at most 20, plus those ticked today, so that a wrong tick can be undone. Ticking uses the route
  of the meeting the item belongs to. Items of cancelled meetings are left out, because those meetings are locked.

### 8. Scheduling from the calendar, and free times

- "New event" offers **Event** or **1:1** when there is somebody to meet. The page puts the forms of the two features side by
  side (ADR 0049: features never import each other).
- The form offers "Find a time" for the two people with the length typed there (`calendar.manage_own`). For a series it looks
  at the first meeting only, and says so. It searches as soon as it opens, because the people, the length and the first
  day are known. The request (`api/calendar/find-time.ts`) and the list of suggestions (`FreeSlots`) are shared; the event
  form keeps its own panel, where the length and the day are chosen first.
- After scheduling, the calendar stays where it is and says so; the 1:1 page opens the new meeting, as before.

## Privacy

- `one_on_one_series` holds two employee ids and times, no text. Erasing a person deletes the series together with the
  meetings (ADR 0020). The export says how often a meeting repeats.
- A later meeting that is kept as cancelled instead of deleted can tell the other person that something private was written
  in it. Deleting somebody's private notes without asking would be worse.
- Still no audit entries for 1:1s, and notifications carry ids, a date and the action only.

## Consequences

- A weekly series keeps about a dozen rows ahead. A calendar page further than 12 weeks ahead does not show them yet.
- If the server sleeps for a long time, the calendar ahead gets shorter until the next sweep.

## Not in this step

Changing how often a series repeats or turning a single 1:1 into one (end or cancel it and schedule anew), skipping leave or
public holidays by itself, accepting or declining, rooms, 1:1s with anybody but the direct manager. Outlook and Google came with
[ADR 0054](0054-calendar-link.md): "1:1 with" and the name, never what it is about.
