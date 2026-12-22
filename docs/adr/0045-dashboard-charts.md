# ADR 0045: Dashboard charts

Status: accepted (2026-12-22). Extends ADR 0034 and ADR 0044.

## Context

The dashboard had three chart pieces (bars, a meter, a sparkline) and few chart widgets. People want more graphs, and
widgets now know how wide they are drawn (ADR 0044), so a chart can show more when it has room. The existing chart colours
were not checked: two neighbouring hues were too close for normal vision in light mode and every dark hue was too light.

## Decision

- **No chart library.** Hand-made SVG/CSS in `features/dashboard/charts.tsx`; pure data shaping in
  `features/dashboard/chart-data.ts` (unit tested). Every chart is `aria-hidden` and its values are written as text
  beside it (a legend with values, a value at the bar tip, a list for screen readers), so nothing is colour or shape
  alone. Hover shows each mark's name and value (`title`).
- **Forms by job** (the dataviz guidance): one whole split into parts is a **segmented bar** with a legend (not a donut;
  a **pie** only for one whole of at most three parts, see the amendment); one ratio per named row is a **meter list** (not rings or gauges); change over time is a **line** with its
  average as a dashed reference line; magnitude per name is **horizontal bars**; a people × days grid is a **heatmap**
  on a one-hue ramp; date ranges are a **timeline**; hours per day are **stacked columns** with the 8 h target line.
  One axis per chart, never two scales.
- **Marks**: bars at most 24px thick with 4px rounded data ends, square at the baseline; 2px lines; 8px end dots with a
  surface ring; a 2px gap between touching fills; reference lines 1.5px dashed in the secondary text colour, labelled
  with name and number; text always in text colours, never the series colour.
- **Colours** (`tokens.css`): `--chart-1 … --chart-7` are a categorical order checked with the dataviz validator on
  the card surface in both themes (light `#fbf8f7`, dark `#2b211f`): no failures; in light mode four hues are below 3:1
  against the card, which is acceptable only because every value is written as text. Hues are assigned in this fixed
  order and follow the entity, never its rank; more than 7 parts fold into "Other". `--chart-8` is the neutral grey for
  "other" and "not billable". `--chart-seq-1 … 4` is a blue ramp (near zero first) for the heatmap. Status meaning
  (over budget, over-booked) uses the reserved `warning` / `danger` tokens and always comes with a word.
- **Views by width** (`useWidgetSpan()`): a quarter shows the figure and the smallest mark, a half the main chart, three
  quarters and full the chart with every value listed and more data points (more weeks, more people, more projects).
- **Data**: only existing scoped endpoints, read with the viewer's rights (analytics counts with small-group
  suppression, capacity, tasks, projects, goals, leave, time reports). Nothing new is collected or stored. A figure the
  server withholds (small group) says so in words.

## Consequences

- New widget ids (all in the default layout since 2026-12-22, in pairs of halves before the notifications so every row
  stays full at four columns; workspaces with a stored layout keep theirs): hours trend, top projects, budgets, absence by type, who is
  away, headcount by department, work mode, workload heatmap, task flow, project health, goal status, review cycle.
  The hours widget becomes billable / not billable per day; the goals card lists more goals when wider.
  Ids and permissions (`features/dashboard/chart-widgets.tsx`, default width a half): `chart_hours_trend`,
  `chart_top_projects`, `chart_absence_types`, `chart_departments`, `chart_work_mode` (`analytics.view_team`, one shared
  12-week analytics query); `chart_budgets` (`time.report_project`; budget use is all-time like the reports page);
  `chart_away` (`leave.view`; approved leave of the days shown, masked types read "Absent"); `chart_workload_heatmap`
  (`capacity.view`, this week); `chart_task_flow` (`task.view`, one `pageSize: 1` request per status reading the total);
  `chart_project_health` (`project.view`, first page of active projects, "of N" when there are more);
  `chart_goal_status`, `chart_review_cycle` (`analytics.view_company`). Leave types keep their slot by system key, the
  workspace's own types follow, the masked/unknown type is the neutral slot.
- The role tree and the time week chart pick up the new hues (same slots).
- A new chart picks its form from this list and its colours from the slots; a new hue needs a validator run first.

## Amendment (2026-12-22): a pie for three parts, and five widgets with better views

- **Pie** (`PieChart`, geometry `pieArcs`): allowed for one whole of **at most three parts**, where angles are still
  easy to compare; clockwise from 12 o'clock in the entity's fixed order, slices parted by a 2px line in the card colour,
  always beside a legend with value and share. Used by "Where people work" (office, remote, field; slot by
  `ATTENDANCE_MODES`). Every larger split stays a segmented bar.
- **Waiting for me**: the total as a figure, one horizontal bar per kind (longest first) and what is late in danger words
  (`countLate`: review parts past due, checklist steps past their date).
- **Active projects**: off track first, then at risk (count strip with icon and word, a coloured edge per row, status
  pills in the solid `danger` / `warning` pairs), "Ended …" when the end date passed.
- **My tasks**: open tasks split by status (segmented bar + legend, same slots as task flow), the overdue count, and the
  next due tasks with a due chip (`dueChip`: overdue in danger, today in warning).
- **Latest notifications**: a feed grouped Today / Yesterday / Earlier (`groupByDay`, the user's time zone), an icon
  per area (`notificationArea`), unread marked in weight and words, relative time (`formatRelative`), opening marks
  read (`useOpenNotification`, shared with the page), "Mark all read"; wide adds counts by area over 14 days.
