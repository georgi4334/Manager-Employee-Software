# ADR 0053 — Comments on tasks

Status: accepted (2027-01-02) · Phase 6 step 3 · Builds on [ADR 0004](0004-notifications.md), [0011](0011-gdpr-export-erasure.md), [0014](0014-tasks.md), [0049](0049-frontend-architecture.md)

## Context

Questions about a task ("which browser was it?") are asked outside InTime, so the answer is never where the work is.

There is a second gap: **a task cannot be opened**. Its description is only shown in the form to edit it, and only the
project lead, HR and Admin may open that form. The person who does the work cannot read what it is about.

## Decisions

### 1. A task opens in a dialog with its own address

`/tasks?task=<id>` opens the task over the list or the board: description, person, dates, hours, milestone, the status list
for people who may move it, Edit and Delete for people who may edit it, and the talk below. Everybody who can see the task can
open it (`GET /tasks/:id`, `task.view`). Back closes it, and the address can be shared; for somebody who cannot see the task
the dialog says that it is gone or not theirs, as the API does (`404`).

The whole card opens the task. Search, notifications and the dashboard card "My open tasks" open it as well.

### 2. One table for comments and moves

`task_activity` holds what happened on a task, newest last. Two kinds, so the talk and the moves are one list with one way to
page, and a move stands where it happened in the talk:

| Kind      | Holds                                     | Who made it                                                                        |
| --------- | ----------------------------------------- | ---------------------------------------------------------------------------------- |
| `comment` | the text, `edited_at` once it was changed | always an employee                                                                 |
| `status`  | from which status to which                | an employee; nobody for an account without an employee record, or after an erasure |

- Row Level Security, composite foreign keys, a check that each kind has its own fields and no others.
- Rows go with their task (`ON DELETE CASCADE`). A task with logged time still cannot be deleted (ADR 0014).
- Ids are time-ordered; they are the order of the list and its cursor.
- **Moves are written from now on** in the transaction that changes the status; earlier ones are not known. Two moves of the same
  person within 5 minutes with nothing in between are one (`joinMoves`, pure), and a move straight back leaves nothing: a slip with
  the mouse is not history. Somebody without an employee record cannot be told apart from others, so their moves are not joined.
  Nobody is notified about a move.

### 3. Who may do what

No new permission.

| What             | Who                                                                               |
| ---------------- | --------------------------------------------------------------------------------- |
| read, write      | whoever sees the task (`task.view`); writing also needs an active employee record |
| edit a comment   | its author only                                                                   |
| delete a comment | its author, and whoever may edit the task (project lead, HR, Admin)               |

- A task, or a comment on it, that the caller cannot see is `404`.
- Somebody else's comment is never changed, only removed. That is the one audited action (`task.comment_removed`: ids, never the text).
- The page says under the box who can read a comment, because managers, HR and Admin are among them.

### 4. Mentions

A mention is stored as `@[<employee id>]` inside the text, never as a name. The API sends the names of the mentioned people
along, read at that moment. So a new name is right everywhere, and the name of an erased person is gone from the comments of others.

Who can be mentioned (`GET /tasks/:id/people`): the project lead, the people on the project, whoever has the task, and whoever
commented and can still see the task, as long as they are active. Somebody who left the project would not be told, so they are not
offered. Any other id is refused (`unknown_employee`), so a mention never tells somebody about a project they have nothing to do with. Editing checks only the people who are new in the text. At most 10 people per comment.

In the browser the box holds plain text. A name from that list after an @ is a mention, whether it was picked or typed; capitals and accents
do not matter, and two people with the same name get a number. While the list is not there yet, a text with an @ and a name is held back
with a reason, instead of being sent without the mention.

### 5. Who is told

| Type             | Who                                                                       | In the app | E-mail |
| ---------------- | ------------------------------------------------------------------------- | ---------- | ------ |
| `task.mentioned` | the people mentioned                                                      | on         | on     |
| `task.commented` | whoever has the task, the project lead and everybody who commented before | on         | off    |

- Never the author, never both for the same comment, and only active people with an account **who can still see the task**
  (their permissions are read at that moment): somebody who left the project hears nothing more.
- Parameters: project id, task id and the reference (`WEB-12`). Never the text, the title or who wrote it.
- **A new one takes the place of the unread one** about the same task: ten comments are one line in the inbox. This is a setting of the type
  (`replacesUnread`, the parameter that says what it is about); the delivery does it. A notification whose e-mail is just being sent stays.
- An edited comment tells only people who are newly mentioned. A deleted one tells nobody.
- `task.assigned` now carries the task id too, so it opens the task. It is optional: events of the previous release have none.

### 6. Reading and writing

- `GET /tasks/:id/activity?before=<id>`: 20 entries, newest first, and a cursor for earlier ones. The page shows them oldest first with
  "Show earlier" on top.
- An open task asks again once a minute and when the person comes back to the tab. No live connection.
- Text and the description are plain text. Web addresses in them become links in the browser: only `http` and `https`, in a new tab, with
  `noopener noreferrer`, built as elements and never inserted as HTML.
- What was typed and not sent stays when the dialog closes, until the person leaves the page. It is kept in memory only.
- Cards show the number of comments when there are any (`commentCount`).

### 7. Privacy

- **Export:** the comments the person wrote (with the names they mention) and the moves they made. Comments of others that mention them are not part of it: they are the
  words of somebody else.
- **Erasure:** their comments are deleted, their name is taken off the moves, and mentions of them show the name of an erased person.
- A person who leaves keeps their comments, as they belong to the work.
- The AI assistant does not get comments: its task tool answers a fixed list of fields.

## Consequences

- One migration that only adds: the previous release does not know the table, and a task it deletes takes the rows along.
- A comment costs one short permission lookup per person who is told. Talks on tasks have few people.
- The description of `task.view` now says that it covers comments, in the role editor as well.

## Not in this step

Attachments and pictures (no file storage yet), answers under a comment, reactions, comments on projects or goals, muting one task,
answering by e-mail, comments in the search.
