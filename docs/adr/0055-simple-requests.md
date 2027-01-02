# ADR 0055 — Simple requests

Status: accepted (2027-01-02) · Phase 6 step 5 · Builds on [ADR 0008](0008-leave.md), [0011](0011-gdpr-export-erasure.md), [0038](0038-waiting-for-me.md), [0040](0040-onboarding-checklists.md)

## Context

"I need a monitor", "please give me access", "I need a certificate of employment": today this is asked by e-mail or in the corridor, and nobody
can see whether it was decided. People need one place to ask, and whoever takes care of it needs one list.

## Decisions

### 1. One step, one answer

A person picks a kind, writes up to 500 characters and sends it. Whoever takes care of it approves and does it, or declines.

| Status      | Meaning                                        | Next                                         |
| ----------- | ---------------------------------------------- | -------------------------------------------- |
| `waiting`   | sent, not decided                              | `approved`, `declined`, `withdrawn`          |
| `approved`  | will be done                                   | `done` (or `withdrawn` when a person leaves) |
| `done`      | done                                           | –                                            |
| `declined`  | not possible, always with an answer            | –                                            |
| `withdrawn` | taken back before the decision, or person left | –                                            |

- The answer is one text of up to 500 characters: required when declining, optional when approving. There is no conversation and no editing: a request
  is taken back and sent again.
- Every step is one conditional update on the status it starts from. When two people decide at once, the first counts and the other gets
  `CONFLICT` (`field: status`).

### 2. Kinds

`request_kind`: a name, who takes care (`manager`, `hr`, or `person` with one employee), and whether it is active.

- Every workspace starts with three: equipment and access go to the manager, a certificate goes to HR. They have a `key` and no name, so they
  are translated like the built-in leave types (ADR 0008). Giving one a name replaces the translation.
- HR adds, renames and switches off kinds (at most 30, names are unique without regard to case). A kind is never deleted, as old requests point to it.
  Old requests show its name of today.
- Workspaces that exist already get the three from a migration (`request_kinds_backfill`: the first one missed them where the table owner is bound
  by RLS), new ones from `TenantProvisioningService`.

### 3. Who takes care of a request

Decided once, when it is sent, and stored (`handler_employee_id`; empty = the HR group, everybody with `request.handle`). Changing the kind or the
manager later moves nothing. It goes to HR when

- the person has no manager, or the chosen one has left or has no account to sign in with;
- the person would take care of their own request.

The form says where the request will go before it is sent.

**Nobody decides their own request**, whatever their role. If the only person in HR asks, an administrator decides.

### 4. Who sees it

The person who asked and whoever takes care of it. Everybody else gets `404`, also HR when the manager takes care of it, and a manager when it is HR.

| Permission             | Employee | Manager | HR  | Admin | Meaning                                            |
| ---------------------- | -------- | ------- | --- | ----- | -------------------------------------------------- |
| `request.create`       | own      | own     | own | own   | send a request                                     |
| `request.handle`       | –        | –       | all | all   | belong to the HR group that takes care of requests |
| `request.manage_kinds` | –        | –       | all | all   | change the list of kinds                           |

A manager or a named person needs no permission for what was sent to them, like the assignee of a checklist step (ADR 0040). So the lists and steps are
`@Authenticated()` and `RequestsService` decides.

### 5. Somebody leaves

In the transaction of the deactivation: their own open requests become `withdrawn`; open requests they took care of go to the HR group, which is told;
kinds that named them go to HR. Sending locks the employee rows it relies on, the sender first and then who takes care
(the order of a deactivation, so the two never wait for each other), and a request cannot slip past a departure at the same moment.

When an administrator only disables an account and the person stays, the open requests they took care of go to the HR group too: nobody could
decide them. Their own requests and the kinds that name them stay; while they cannot sign in, new requests go to HR anyway.

### 6. Notifications and audit

- `request.received` (to whoever takes care) and `request.updated` (to the person, on every step). **Only the id**: not the kind, the text,
  the answer, the name or the outcome. A newer `request.updated` takes the place of the unread one about the same request.
- Audited: `request_kind.created|updated` with ids and field names. Requests are not: the request itself says who decided and when.

### 7. Privacy

- The text is free text about a person. The form asks people not to write about their health.
- A finished request is deleted 12 months after it was finished (`REQUEST_KEEP_MONTHS`; sweep step `requests`). Open ones stay.
- Export: the person's requests with the answers, and the answers they wrote to others (not to whom).
- Erasure: deletes their requests; on requests of others their name and their answer are removed.

### 8. Web

`/requests` in "My workday": **My requests**, **To handle** and **Kinds** (`request.manage_kinds`). Everybody sees the first two, as the
permissions cannot say whom a kind names. The menu entry and
the search need one of the three permissions, the page itself none. New request (`?new=1`), approve, decline and a kind are dialogs. "Waiting for me" lists what the person has to decide or mark as done.

## API

| Route                                                   | Protection             |
| ------------------------------------------------------- | ---------------------- |
| `GET /requests?box=mine\|handle&page&pageSize`          | signed in, own lists   |
| `GET /requests/options` (active kinds, where each goes) | `request.create`       |
| `POST /requests`                                        | `request.create`       |
| `POST /requests/:id/withdraw`                           | signed in, own request |
| `POST /requests/:id/decide`, `/:id/done`                | signed in, takes care  |
| `GET\|POST /requests/kinds`, `PUT /requests/kinds/:id`  | `request.manage_kinds` |

## Not included

Money and expenses, files, a list of devices, several approvals, reminders, passing a request to somebody else, comments. When a manager is away for
long, the person takes the request back; HR can change who takes care of the kind.
