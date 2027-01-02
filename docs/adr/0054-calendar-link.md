# ADR 0054 — Calendar link

Status: accepted (2027-01-02) · Phase 6 step 4 · Builds on [ADR 0002](0002-authentication.md), [0008](0008-leave.md), [0010](0010-calendar.md), [0028](0028-calendar-advanced.md), [0052](0052-one-on-ones-in-the-calendar.md)

## Context

People live in Google Calendar, Outlook or the calendar of their phone. Their events, leave and 1:1s are in InTime only, so they look
in two places or miss something.

All of these calendars can subscribe to an address that answers with an iCalendar file (RFC 5545). They read it from their own servers,
without a browser and without signing in, so the address itself has to be the key.

## Decisions

### 1. One direction, one address per calendar

A person connects a calendar with a private address and sees InTime there. Nothing comes back: changes are made in InTime.

Each connected calendar is a row of its own (`calendar_link`) with its own address, at most 5 per person. So a lost phone is
disconnected without touching Google, and the address never has to be shown again: whoever needs one more connects one more.

The row says which calendar it is (`google`, `outlook`, `apple`, `other`), which parts it has, when it was made and when it was last read.
The kind only chooses the name and the instructions on the page. Nothing is stored about who read it (no IP address, no device).

### 2. What is in it

Four parts, each with a switch, changeable later without a new address:

| Part       | What                                                                                          | Shown as                        | Busy                       |
| ---------- | --------------------------------------------------------------------------------------------- | ------------------------------- | -------------------------- |
| `events`   | own events, invitations not declined, events of the company and of the person's **own** teams | title, time, place              | timed ones; whole days not |
| `leave`    | own approved leave                                                                            | "Leave", never the type         | whole days; half days not  |
| `meetings` | own 1:1s that are not cancelled                                                               | "1:1 with" the other one's name | yes                        |
| `days_off` | the days off HR added for everybody or for the person's country                               | their name                      | no                         |

- **Never in it:** descriptions, guests and their answers, the leave type, agenda, notes and action items, leave of colleagues. An invitation
  without an answer is "tentative".
- Somebody who may see the calendars of all teams still gets only the teams they belong to or lead, or their calendar would fill up.
- National holidays are left out, as other calendars have them.
- From 3 months back to 12 months ahead, at most 2,000 entries. When there are more, the oldest past ones are left out first, then what is
  furthest ahead. The calendar is asked in pieces of three months, as its own limits are made for one page.
- "Leave" and "1:1 with" are written in the person's language, else the workspace's. This is text made by the server, like in e-mails.

### 3. Every look is a request of that person

The feed has no rights of its own. It finds the person by the address, loads their permissions **at that moment** and reads through the same
services as the page (`CalendarService`, `LeaveRequestsService`, `OneOnOnesService`, `LeaveSettingsService`). A part whose permission is gone is
left out (`calendar.manage_own`, `leave.view`, `one_on_one.manage`); without `calendar.manage_own` there is no feed at all.

### 4. The file

`ics.ts`, pure functions, no library:

- **Series are written out**, one entry per occurrence. Other calendars read a rule differently: a monthly event on the 31st moves to the last day
  in InTime (ADR 0028), others skip it.
- Times are written in UTC, so the file needs no time zone definitions. A time that does not exist on the day the clocks change is an hour later.
- Whole days end on the day after (the format excludes the last day).
- Text is escaped and stripped of control characters, lines are folded at 75 bytes without cutting a letter in half.
- Every entry has a stable id (`UID`), so a moved event moves instead of appearing twice. It links back to InTime.
- `REFRESH-INTERVAL` and `X-PUBLISHED-TTL` ask for one look an hour. Google and Outlook decide themselves, up to a day.

### 5. Routes

| Route                         | Who                   | What                                                        |
| ----------------------------- | --------------------- | ----------------------------------------------------------- |
| `GET /calendar/links`         | `calendar.manage_own` | the person's own links, and whether the company allows them |
| `POST /calendar/links`        | `calendar.manage_own` | creates one; the only answer that contains the address      |
| `PATCH /calendar/links/:id`   | `calendar.manage_own` | changes the parts                                           |
| `DELETE /calendar/links/:id`  | `calendar.manage_own` | ends it at once                                             |
| `GET /calendar/feed/:address` | `@Public()`           | the file; `404` for everything that is not a live address   |

Somebody else's link is `404`, for everybody. There is no list for the administrator.

### 6. The company decides whether it is allowed

`tenant.calendar_links_enabled`, on at first, in the workspace settings (`admin.tenant.settings`, audited as `workspace.updated` with the field name).
Off: every address answers `404` at once and no new one can be made. The links stay, so switching it on again brings them back.

## Security

Our rule is that secrets live in httpOnly cookies, never in an address ([ADR 0002](0002-authentication.md)). This is the one exception, because the
reader is somebody else's server. What makes it acceptable:

- **Little to win.** The address reads the chosen parts of one person. It cannot change anything and opens no other route.
- **Cannot be guessed or looked up.** 256 random bits; only the SHA-256 hash is stored, and it is shown once, in an answer with `no-store`.
  The page keeps it in the open dialog only, not in the query cache or the browser's storage.
- **Same answer for everything that is wrong:** unknown, ended, switched off, account disabled, person left.
- **Not in the log.** The request log writes the address and, separately, the values of its parts (`req.params`). `redactUrl` masks the first,
  the second is no longer logged for any route. Error alerts only know the pattern of the route (ADR 0048).
- **Nobody can make one unnoticed.** The person gets a notification (`calendar.connected`, in the app and by e-mail; neither can be switched off).
- **Across workspaces only once.** The hash is looked up with the system connection in one file (`link-lookup.service.ts`, lint exception);
  it answers with three ids, and everything after that runs under the Row Level Security of that workspace.
- **Limits**, counted in memory before the database is asked: 12 looks an hour per address and 120 a minute per sender. They keep a phone that
  asks every minute from keeping the free database awake. A look also does not count as somebody using the app, which would keep the worker
  sweeping (ADR 0004): nobody is there when Google looks at night.
- **No `webcal://` button.** Some calendars turn it into an unencrypted request first, and the address would travel readable.
- **Not in a backup**, like the sign-in tokens (ADR 0048): a restore must not bring an ended address back to life. People connect again.
- A new password does not end the links, as they are not sign-ins. The list shows when each one was last read.

What we cannot take back is what was copied already. It disappears when the person removes the calendar there, and the page says so.

## Privacy

- The person is told before they connect that titles, times and places are copied to the other calendar, and that a 1:1 names the other person.
- **Export:** kind, parts, when it was made and last read. Never the address or its hash.
- **Erasure and leaving** delete the links. A disabled account only pauses them.

## Consequences

- One migration that only adds: a table and a column with a default. The previous release knows neither.
- The address must be reachable from the internet. On a developer's computer it opens in the browser and downloads the file.
- **Open risk:** on the free plan the API sleeps and needs about a minute to wake up. How long Google and Outlook wait is not documented.
  They try again later, and the hourly job wakes the API once an hour. It is checked at the first release (runbook); a server that does not sleep solves it.

## Not in this step

Reading Google or Outlook calendars, answering invitations from there, links for a team or the company, leave of colleagues, a list for the
administrator, descriptions.
