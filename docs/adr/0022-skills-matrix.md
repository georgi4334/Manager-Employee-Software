# ADR 0022 — Skills matrix: a skill catalog and who has which level

Status: accepted · Phase 3 step 4 · Builds on [ADR 0003](0003-roles-and-permissions.md), [0007](0007-organization.md), [0011](0011-gdpr-export-erasure.md), [0013](0013-clients-and-projects.md)

## Context

HR, managers and colleagues should be able to answer **"who knows what, and how well?"** and employees should be able to say
what they can do. The permission catalog already has `skill.view` (own / team / all), `skill.update` (own / team / all)
and `skill.manage_catalog` (HR, Admin). Out of scope: project skill requirements and staffing suggestions (they join this
with Capacity later), certificates and expiry dates, endorsements by colleagues, skill gap reports, AI suggestions.

## Decisions

### 1. Data (three tables, RLS, composite `(tenant_id, id)` foreign keys)

- `skill_category`: `name` (≤ 60, unique per workspace), `position`.
- `skill`: `category_id`, `name` (≤ 60, unique per workspace, compared without regard to case), `description` (≤ 300),
  `archived_at`. Names belong to the workspace and are **not translated**.
- `employee_skill`: `employee_id`, `skill_id` (unique pair), `level` 1–5, `assessed_by_employee_id`, `assessed_at`.

Levels have fixed meanings, translated in the web app:

| Level | Name       | Meaning                                   |
| ----- | ---------- | ----------------------------------------- |
| 1     | Beginner   | has just started and needs help           |
| 2     | Basic      | does simple tasks with some help          |
| 3     | Proficient | works alone on usual tasks                |
| 4     | Advanced   | solves hard problems and helps others     |
| 5     | Expert     | sets the standard; others come for advice |

`assessed_by` shows whether a level is a **self-assessment** (the employee) or was set by a manager or HR. The last writer
wins; there is no history.

### 2. Who may do what

| Action                          | Permission                                     | Scope                                                                           |
| ------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------- |
| read the catalog                | `skill.view`                                   | anyone who holds it                                                             |
| see a person's ratings          | `skill.view` through `authz` on the employee   | own / team (self, reports, their reports) / all; a person out of scope is `404` |
| set or remove a rating          | `skill.update` through `authz` on the employee | the same scopes; **a manager can rate their team**, an employee only themself   |
| create, rename, archive, delete | `skill.manage_catalog`                         | HR and Admin                                                                    |

An archived skill keeps its ratings and shows in the matrix but cannot be newly rated (`skill_archived`). A skill can be
deleted only while nobody has rated it (`CONFLICT`, `field: in_use`), a category only while it holds no skills.

### 3. Matrix

`GET /skills/people` lists the active people the caller may see with their ratings, filterable by category, **skill and
minimum level** ("who knows React at level 3 or more"), and name; paged. The web app shows them as cards (no wide table
on a phone). **With a skill, who knows it best comes first** (equal levels by name); the order is made on the server
because the list is paged.

### 4. Audit, notifications, privacy

- Catalog changes are audited (ids and field names, never names). Ratings are personal data and are **not audited**.
- No notifications.
- Export lists the person's ratings (skill name, category, level, who set it, when). Erasure deletes the person's ratings;
  the catalog is not personal data.
- A deactivated person drops out of the matrix; ratings stay until erasure.

### 5. Web

`/skills` with three tabs: **My skills** (everyone: a level per skill, grouped by category), **People** (the matrix as
cards; for those who may rate others, an edit action per person) and **Catalog** (HR/Admin: categories and skills).
Nav entry for `skill.view`.

**My skills** (redesigned 2027-01-01):

- **The page shows what a person can do, not a form to fill in.** No numbers, no percentage of "rated" skills: nobody is
  expected to know everything in the catalog. (A first version with boxes 1 to 5 for every skill looked like a school test.)
- A summary card (how many skills, the strongest: at most five from Proficient up), a search that ignores case and accents
  (in the browser, because the whole catalog is loaded anyway), then one card per category, two side by side from `lg`.
- A card lists the skills the person has; the others are **"+" pills** below. A tap on one adds a row without a level and
  nothing is saved until a level is chosen. New rows come last, next to the pills, and are in catalog order on the next visit.
- A level is a **bar in five parts** with the level as a word; one tap saves. Under the mouse the bar and the word show what
  the level would become. The x takes the skill off the list, which removes the level. A change shows at once and nothing is
  locked; quick taps are sent one after the other. A refused change goes back and says why at that skill.
- Each level has its own colour, from cool to warm: Beginner grey-blue, Basic teal, Proficient violet, Advanced magenta,
  Expert the app's orange (tokens `--level-1 … 5`). Bar and word share it. No red or green, which would read as marks, and
  never colour alone: the word and the length of the bar say the same.
- The parts are a radio group ("Level of SQL"): one Tab stop, arrows change the level. The keyboard focus goes along when a
  skill moves from a pill to a row and back. "What the levels mean" opens the table above.
- **Who rated it is shown only when it was somebody else.** An archived skill shows its level and can only be removed.

**People** (redesigned 2027-01-01):

- **One search box for names and skills.** What is typed filters the names and suggests up to five skills, two categories and
  three people (`suggestions`, pure; an ARIA combobox). A picked skill or category becomes a pill, one at a time; only a skill
  has a second pill with the lowest level, in words. A picked person opens. When nobody has the typed name but a skill does,
  the empty list offers that skill.
- **Small cards**, three side by side from `xl`: initials, name, number of skills and the three best (`cardSkills`): of the
  category, or only the skill that was looked for, then with its level bar. The whole card opens the person.
- **A person opens in a dialog** with the same rows as My skills. Those who may not rate the person only see the levels.
  The dialog stays open while a level is being saved.

**Catalog** (redesigned 2027-01-01):

- **One dialog, "Add to catalog", for categories and skills.** A category is a pill to pick, or "New category" opens its name;
  then skills are typed one after the other (Enter, comma or the plus makes a pill, a pasted list is split). A new category may
  stay empty. Opened from a category, that one is picked. Descriptions are added later, by editing the skill.
- Names the catalog has already, archived ones too, are left out and named in the dialog (`checkNames`, pure). The category
  and the skills are single requests one after the other (`useAddToCatalog`); when one is refused, what was saved leaves the
  form and the rest stays.
- **Category cards** like My skills: a row per skill that opens it (name, description, category, and Delete while nobody has
  the skill) with an archive button at its end. Archiving takes one tap, can be undone in the toast, and puts the skill under
  "Archived" at the end of the card, from where it can be restored. Nothing asks first, because nothing is lost.
- Deleting asks first and is offered only where the server allows it (`canDelete`).

## Consequences

- Without history, "who rated me lower" cannot be answered; that avoids a performance-review shadow system (Phase 4 owns
  reviews).
- A manager sees skill levels of their whole team (not only direct reports), as the permission catalog says.
