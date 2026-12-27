# ADR 0044: Dashboard grid (widths and moves in two directions)

Status: accepted (2026-12-22). Extends ADR 0034. Amended the same day: widths are quarters (see below).

## Context

The dashboard (ADR 0034) is an ordered list of widgets with a fixed size each (stat, card, wide) and move up/down
buttons. Administrators want to shape it like a board: give a widget more room and place it beside or below another
one. Widgets should be able to show more when they have more room.

## Decision

- **Widths in quarters.** Every widget on the layout has a span `1 | 2 | 3 | 4` (`DashboardSpan`): a quarter, a half,
  three quarters or the full row of the widest grid. Each widget has a default span in the catalog
  (`WIDGET_DEFAULT_SPAN` in contracts: stat cards and list cards 1, chart cards 2). The grid has **4 columns from
  `xl`**, 3 from `lg`, 2 from `sm` and 1 on phones; a span takes at most the columns there are (so on `lg` three
  quarters and full are both the whole row). The first version used thirds (3 columns from `lg`), which made the small
  boxes too wide; migration `20261222120000_dashboard_spans_quarters` maps stored thirds to 1/3 → 1/4, 2/3 → 1/2 and
  full → full.
- **Stored beside the ids**: `dashboard_layout.widget_spans smallint[] NOT NULL DEFAULT '{}'`, values 1–4 (CHECK). The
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
  width choice (four toggle buttons "Quarter", "Half", "Three quarters", "Full width" with `aria-pressed`, in a group named after
  the widget) and remove. A changed width is visible at once in the preview.
- **Views by width**: the page wraps each widget in `WidgetSpanContext`; `useWidgetSpan()` returns the span **as
  rendered** (1 on phones, at most 2 on tablets, 3 on `lg`). Shared pieces adapt to it (list rows flow into 1, 2 or 3 columns);
  widget-specific views per width come in the next step.

## Consequences

- The default layout's order was adjusted so its rows fill up at 4 columns: four stat cards, then attendance, tasks and the hours chart (a half), then four list cards.
- Existing stored layouts keep their order and get default spans.
- A new widget adds its default span to `WIDGET_DEFAULT_SPAN` (typecheck fails otherwise).
- Drag and drop (added 2026-12-27, see below), free placement with gaps, per-person layouts and heights stay out of scope.

## Amendment (2026-12-22): one-row edit toolbar

- While arranging, each widget has **one toolbar row that never wraps** (`features/dashboard/edit-toolbar.tsx`): the
  widget's icon and name, a **width menu**, a **move pad** and, behind a divider, **remove**. Every control is 44px.
- Width menu: the button shows a four-cell picture (`SpanGlyph`) and `1/4`…`4/4`, named "Width of X: Half"; the menu
  lists Quarter, Half, Three quarters, Full width as `menuitemradio` (arrow keys, Home/End, Escape returns focus).
- Move pad: "Move X" opens the four arrows as a cross (same names and the same `gridMoveTarget` disabling). It stays
  open while moving; arrow keys inside it move the widget; focus stays on a working arrow; the card scrolls into view
  and a polite live region says "X: position 3 of 12".
- Remove is red on hover and focus. The last removal can be undone from a toast ("X removed · Undo", 6 s, focus on
  Undo) until the next removal, Save or Cancel; Undo restores place and width.

## Amendment (2026-12-22): motion while arranging

- Every change in edit mode plays a short FLIP (`shared/lib/flip-motion.ts`, `useFlipMotion`): the page
  calls `capture(focus, removing)` before it changes the draft, the hook measures the cards (relative to a `relative`
  frame around the grid, so scrolling does not count) and plays after React has laid out the new order.
  - Moved cards slide from their old place (`--dur-base` × 0.85, `--ease-ios`).
  - A card that changed width does not stretch: it fades in at its new size while a tinted box (`bg-primary/15`)
    grows or shrinks from the old size to the new one.
  - A removed card fades and shrinks where it was (a copy, `--dur-fast`); an added or restored card fades in.
  - The widget acted on gets a short primary ring after it lands, so the eye finds it.
- Transform and opacity only, no layout animation. Nothing plays with reduced motion, in tests or without
  `element.animate`; `flipDelta` is pure and tested.

## Amendment (2026-12-22): adding from a picker, a clearer undo, slower motion

- **Adding** no longer sits below the grid. "Add widget" in the sticky edit bar and a dashed "Add a widget" tile at the
  end of the grid (with how many are available) open `WidgetPicker` (`Modal`, a bottom sheet on phones): a search
  (accent- and case-insensitive) and the widgets not on the dashboard grouped Figures / Charts / Lists and cards
  (`pickerGroup` by id), each with its icon, default width (`SpanGlyph` and words) and "hidden for you" when the
  editor cannot use it. Choosing one closes the picker, adds it at the end, scrolls to it, fades it in with the ring
  and focuses its toolbar.
- **Undo toast**: inverse colours (`bg-foreground` / `text-background`), the widget's name, "Removed. Nothing is saved
  until you press Save layout.", a filled Undo button and a countdown line (`.toast-countdown`, transform only, hidden
  with reduced motion); 8 s, centred at the bottom on every screen.
- **Edit bar** sticks 1rem below the top bar (`top-20`), not against it.
- **Timings**: a move or fade-in ≈ `--dur-base` × 1.3 (≈ 400 ms), a removal `--dur-base`, the width box ≈ 500 ms, the
  ring about 1 s after the card lands.

## Amendment (2026-12-27): drag and drop

- With a mouse or pen a widget is dragged by the name side of its toolbar (`useDrag`, ADR 0032). The arrows, the width menu
  and remove stay: they are the way for touch, keyboard and screen readers. The drop is announced like an arrow move, and
  nothing is stored before Save.
- `dropWidget(list, spans, from, target, columns)` (contracts, pure) decides the result. A target is `beside` a widget (before
  or after it) or a `row` of its own. On the **four-column grid rows fill up**:
  - joining another row: the widest widgets give space until the row is exactly four quarters (the dragged one first on a
    tie), and a row with room is filled; the row it left is filled too, narrowest first;
  - a row that already has four widgets trades one: the widget under the pointer takes the dragged one's place and width;
  - inside its own row only the order changes; a row of its own is full width;
  - an untouched row keeps its gap, unless a widget of the next row would now jump into it.
- On fewer columns only the order changes: the stored widths belong to the desktop layout.
- Every preview starts from the layout at the beginning of the drag, so passing over rows never adds up. What is under the
  pointer is worked out by the pure `dashboardTarget` (`features/dashboard/drop-target.ts`) from the laid-out boxes
  (`offsetLeft` etc., which running motion does not change). A large widget's copy shrinks to 360px.
