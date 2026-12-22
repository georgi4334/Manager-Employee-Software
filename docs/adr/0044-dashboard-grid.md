# ADR 0044: Dashboard grid (widths and moves in two directions)

Status: accepted (2026-12-22). Extends ADR 0034.

## Context

The dashboard (ADR 0034) is an ordered list of widgets with a fixed size each (stat, card, wide) and move up/down
buttons. Administrators want to shape it like a board: give a widget more room and place it beside or below another
one. Widgets should be able to show more when they have more room.

## Decision

- **Widths in thirds.** Every widget on the layout has a span `1 | 2 | 3` (`DashboardSpan`): a third, two thirds or the
  full row of the desktop grid. Each widget has a default span in the catalog (`WIDGET_DEFAULT_SPAN` in contracts:
  stat cards and list cards 1, chart cards 2). The grid has **3 columns from `lg`**, 2 from `sm` (span 1 = half, 2 and 3
  = full) and 1 on phones (everything full width).
- **Stored beside the ids**: `dashboard_layout.widget_spans smallint[] NOT NULL DEFAULT '{}'`, values 1–3 (CHECK). The
  arrays are parallel; there is deliberately **no length CHECK**, so the previous release (which writes `widgets`
  only) keeps working during a deploy. On read, `normalizeDashboard(ids, spans)` drops unknown and repeated ids together
  with their spans and gives any missing or invalid span the widget's default. Still not personal data.
- **API** (compatible both ways): `PUT /dashboard/layout` takes `{ widgets, spans? }`; `spans`, when sent, must have
  one value per widget (`VALIDATION_FAILED`, `spans_mismatch`); without it every widget gets its default span. The
  response adds `spans` (always one per widget). Audit `dashboard.updated` carries `{ widgets, spans }`.
- **Moves follow the grid as it is shown.** The rows come from the pure `placeWidgets(spans, columns)` (left-to-right
  flow, a widget that does not fit starts the next row; the DOM order stays the reading order, no dense packing). In
  `moveInGrid(list, spans, index, direction, columns)`:
  - **left / right** swap the widget with its neighbour **in the same row** (not possible at the row's edge, or when it
    fills the row);
  - **up** places it at the position of the widget in the row above that covers its first column (or that row's last
    widget), **down** right after the widget covering that column in the row below; not possible in the first / last
    row.
    The editor uses the column count of the current screen (`useGridColumns`), so on phones up/down are previous/next and
    left/right are disabled.
- **Editing** (unchanged otherwise: Customize → Save / Cancel / Reset): each widget gets move left/up/down/right, a
  width choice (three toggle buttons "One third", "Two thirds", "Full width" with `aria-pressed`, in a group named after
  the widget) and remove. A changed width is visible at once in the preview.
- **Views by width**: the page wraps each widget in `WidgetSpanContext`; `useWidgetSpan()` returns the span **as
  rendered** (1 on phones, at most 2 on tablets). Shared pieces adapt to it (list rows flow into 1, 2 or 3 columns);
  widget-specific views per width come in the next step.

## Consequences

- The default layout's order was adjusted so its rows fill up at 3 columns (the hours chart sits next to the calendar).
- Existing stored layouts keep their order and get default spans.
- A new widget adds its default span to `WIDGET_DEFAULT_SPAN` (typecheck fails otherwise).
- Drag and drop, free placement with gaps, per-person layouts and heights stay out of scope.
