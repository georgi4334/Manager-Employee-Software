import { z } from 'zod';

/** Every widget the dashboard can show, one or more per menu feature (docs/adr/0034-dashboard.md). */
export const DASHBOARD_WIDGETS = [
  'stat_presence',
  'stat_approvals',
  'stat_hours',
  'stat_workload',
  'stat_tasks',
  'stat_team_week',
  'waiting',
  'attendance',
  'leave',
  'approvals',
  'calendar',
  'projects',
  'tasks',
  'time',
  'capacity',
  'goals',
  'one_on_ones',
  'feedback',
  'skills',
  'reviews',
  'analytics',
  'assistant',
  'retention',
  'roles',
  'employees',
  'organization',
  'notifications',
  'chart_hours_trend',
  'chart_top_projects',
  'chart_budgets',
  'chart_absence_types',
  'chart_away',
  'chart_departments',
  'chart_work_mode',
  'chart_workload_heatmap',
  'chart_task_flow',
  'chart_project_health',
  'chart_goal_status',
  'chart_review_cycle',
] as const;
export type DashboardWidget = (typeof DASHBOARD_WIDGETS)[number];

export const MAX_DASHBOARD_WIDGETS = 50;

/** What a workspace shows until an administrator changes it. */
export const DEFAULT_DASHBOARD: readonly DashboardWidget[] = [
  'stat_presence',
  'stat_approvals',
  'stat_hours',
  'stat_workload',
  'attendance',
  'tasks',
  'time',
  'calendar',
  'waiting',
  'projects',
  'goals',
  // charts in pairs of halves, so every row stays full at four columns (docs/adr/0045-dashboard-charts.md)
  'chart_hours_trend',
  'chart_top_projects',
  'chart_task_flow',
  'chart_project_health',
  'chart_workload_heatmap',
  'chart_away',
  'chart_absence_types',
  'chart_budgets',
  'chart_departments',
  'chart_work_mode',
  'chart_goal_status',
  'chart_review_cycle',
  'notifications',
];

/** A widget's width in quarters of the widest desktop row (docs/adr/0044-dashboard-grid.md). */
export const DASHBOARD_SPANS = [1, 2, 3, 4] as const;
export type DashboardSpan = (typeof DASHBOARD_SPANS)[number];

/** The width a widget gets when it is added, and when a stored layout has none for it. */
export const WIDGET_DEFAULT_SPAN: Record<DashboardWidget, DashboardSpan> = {
  stat_presence: 1,
  stat_approvals: 1,
  stat_hours: 1,
  stat_workload: 1,
  stat_tasks: 1,
  stat_team_week: 1,
  waiting: 1,
  attendance: 1,
  leave: 1,
  approvals: 1,
  calendar: 1,
  projects: 1,
  tasks: 1,
  time: 2,
  capacity: 2,
  goals: 1,
  one_on_ones: 1,
  feedback: 1,
  skills: 1,
  reviews: 1,
  analytics: 2,
  assistant: 1,
  retention: 1,
  roles: 1,
  employees: 1,
  organization: 1,
  notifications: 1,
  chart_hours_trend: 2,
  chart_top_projects: 2,
  chart_budgets: 2,
  chart_absence_types: 2,
  chart_away: 2,
  chart_departments: 2,
  chart_work_mode: 2,
  chart_workload_heatmap: 2,
  chart_task_flow: 2,
  chart_project_health: 2,
  chart_goal_status: 2,
  chart_review_cycle: 2,
};

const widgetSchema = z.enum(DASHBOARD_WIDGETS);
const spanSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);

export const dashboardLayoutRequestSchema = z
  .object({
    widgets: z.array(widgetSchema).max(MAX_DASHBOARD_WIDGETS),
    /** One width per widget; without it every widget gets its default. */
    spans: z.array(spanSchema).max(MAX_DASHBOARD_WIDGETS).optional(),
  })
  .refine((body) => new Set(body.widgets).size === body.widgets.length, {
    path: ['widgets'],
    message: 'duplicate_widget',
  })
  .refine((body) => !body.spans || body.spans.length === body.widgets.length, {
    path: ['spans'],
    message: 'spans_mismatch',
  });
export type DashboardLayoutRequest = z.infer<typeof dashboardLayoutRequestSchema>;

export const dashboardLayoutSchema = z.object({
  widgets: z.array(widgetSchema),
  /** One width per widget, in the same order. */
  spans: z.array(spanSchema),
  /** True while the workspace uses the built-in default. */
  isDefault: z.boolean(),
  /** Whether the caller may change the layout (computed by the server). */
  canEdit: z.boolean(),
});
export type DashboardLayout = z.infer<typeof dashboardLayoutSchema>;

/** Keeps known ids only, each once, in their order (the catalog may lose a widget later). */
export function normalizeLayout(ids: readonly string[]): DashboardWidget[] {
  const known = new Set<string>(DASHBOARD_WIDGETS);
  const seen = new Set<string>();
  const out: DashboardWidget[] = [];
  for (const id of ids) {
    if (!known.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id as DashboardWidget);
  }
  return out;
}

/** Moves the widget at `index` one place up (-1) or down (+1); out of range changes nothing. */
export function moveWidget<T>(list: readonly T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return [...list];
  const next = [...list];
  [next[index], next[target]] = [next[target] as T, next[index] as T];
  return next;
}

const isSpan = (value: unknown): value is DashboardSpan =>
  (DASHBOARD_SPANS as readonly unknown[]).includes(value);

/**
 * A stored layout made safe: known ids once each with their spans; a missing or invalid span becomes the widget's
 * default (the previous release stored ids only).
 */
export function normalizeDashboard(
  ids: readonly string[],
  spans: readonly unknown[] = [],
): { widgets: DashboardWidget[]; spans: DashboardSpan[] } {
  const known = new Set<string>(DASHBOARD_WIDGETS);
  const seen = new Set<string>();
  const widgets: DashboardWidget[] = [];
  const out: DashboardSpan[] = [];
  ids.forEach((id, i) => {
    if (!known.has(id) || seen.has(id)) return;
    seen.add(id);
    const widget = id as DashboardWidget;
    const span = spans[i];
    widgets.push(widget);
    out.push(isSpan(span) ? span : WIDGET_DEFAULT_SPAN[widget]);
  });
  return { widgets, spans: out };
}

export interface GridPlace {
  row: number;
  /** First column, from 0. */
  col: number;
  /** Columns taken (the span, at most the column count). */
  width: number;
}

/** Where each widget lands in a left-to-right flow grid; a widget that does not fit starts the next row. */
export function placeWidgets(spans: readonly number[], columns: number): GridPlace[] {
  const cols = Math.max(1, Math.floor(columns));
  let row = 0;
  let col = 0;
  return spans.map((span) => {
    const width = Math.min(Math.max(1, span), cols);
    if (col + width > cols) {
      row += 1;
      col = 0;
    }
    const place = { row, col, width };
    col += width;
    return place;
  });
}

export type GridDirection = 'left' | 'right' | 'up' | 'down';

function moveTo<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

/**
 * Where the widget at `index` goes when moved in a direction (docs/adr/0044-dashboard-grid.md), as a new index in the
 * list, or null when it cannot move that way: left/right swap with the neighbour in the same row; up takes the place
 * of the widget above its first column, down goes right after the widget below it.
 */
export function gridMoveTarget(
  spans: readonly number[],
  index: number,
  direction: GridDirection,
  columns: number,
): number | null {
  const places = placeWidgets(spans, columns);
  const here = places[index];
  if (!here) return null;
  if (direction === 'left' || direction === 'right') {
    const other = index + (direction === 'left' ? -1 : 1);
    return places[other]?.row === here.row ? other : null;
  }
  const row = here.row + (direction === 'up' ? -1 : 1);
  const inRow = places.map((p, i) => ({ ...p, i })).filter((p) => p.row === row);
  if (inRow.length === 0) return null;
  const covering =
    inRow.find((p) => p.col <= here.col && here.col < p.col + p.width) ?? inRow[inRow.length - 1]!;
  // Up: it takes that widget's index. Down: removing it first shifts the widget below one place back, so the same index
  // puts it right after that widget.
  return covering.i;
}

/** Moves the widget at `index` (and its span) in the grid; a move that is not possible changes nothing. */
export function moveInGrid<T>(
  list: readonly T[],
  spans: readonly DashboardSpan[],
  index: number,
  direction: GridDirection,
  columns: number,
): { list: T[]; spans: DashboardSpan[] } {
  const to = gridMoveTarget(spans, index, direction, columns);
  if (to === null || to === index) return { list: [...list], spans: [...spans] };
  return { list: moveTo(list, index, to), spans: moveTo(spans, index, to) };
}

/** The columns of the widest grid: only there do rows share their width when a widget is dropped. */
const FULL_COLUMNS = 4;

/**
 * Where a dragged widget is dropped, always in terms of the layout at the start of the drag: beside a widget, or on a
 * row of its own before a row (the row count means after the last one).
 */
export type DropTarget =
  { kind: 'beside'; index: number; side: 'before' | 'after' } | { kind: 'row'; row: number };

/** The widget the dragged one trades places with: only when it is dropped on another row that already has four. */
export function dropSwapsWith(
  spans: readonly number[],
  from: number,
  target: DropTarget,
  columns: number,
): number | null {
  if (target.kind !== 'beside' || columns < FULL_COLUMNS) return null;
  const places = placeWidgets(spans, columns);
  const row = places[target.index]?.row;
  if (row === undefined || places[from]?.row === row) return null;
  return places.filter((p) => p.row === row).length >= FULL_COLUMNS ? target.index : null;
}

interface Cell<T> {
  item: T;
  span: number;
}

/** Makes a row exactly full: the widest widget gives space (first the dragged one), the narrowest one gets it. */
function fillRow<T>(row: Cell<T>[], dragged?: Cell<T>): void {
  const total = () => row.reduce((sum, cell) => sum + cell.span, 0);
  if (row.length === 0) return;
  while (total() > FULL_COLUMNS) {
    const widest = Math.max(...row.map((cell) => cell.span));
    const cell =
      dragged?.span === widest ? dragged : [...row].reverse().find((c) => c.span === widest)!;
    cell.span -= 1;
  }
  while (total() < FULL_COLUMNS) {
    const narrowest = Math.min(...row.map((cell) => cell.span));
    row.find((c) => c.span === narrowest)!.span += 1;
  }
}

/**
 * Drops the widget at `from` (docs/adr/0044-dashboard-grid.md, "Drag and drop"). On the four-column grid the row it
 * leaves and the row it joins are filled again, a row of four trades one widget, and a row of its own is full width;
 * inside its own row only the order changes. On narrower grids only the order changes: the widths belong to the
 * desktop layout.
 */
export function dropWidget<T>(
  list: readonly T[],
  spans: readonly DashboardSpan[],
  from: number,
  target: DropTarget,
  columns: number,
): { list: T[]; spans: DashboardSpan[] } {
  const same = { list: [...list], spans: [...spans] };
  const places = placeWidgets(spans, columns);
  const here = places[from];
  if (!here) return same;
  if (target.kind === 'beside' && (target.index === from || !places[target.index])) return same;

  const reorder = (before: number) => {
    const to = before > from ? before - 1 : before;
    return { list: moveTo(list, from, to), spans: moveTo(spans, from, to) };
  };
  const rowStart = (row: number) => {
    const first = places.findIndex((p) => p.row >= row);
    return first < 0 ? list.length : first;
  };

  if (columns < FULL_COLUMNS) {
    if (target.kind === 'row') return reorder(rowStart(target.row));
    return reorder(target.index + (target.side === 'after' ? 1 : 0));
  }

  const cells: Cell<T>[] = list.map((item, i) => ({ item, span: spans[i]! }));
  const rows: Cell<T>[][] = [];
  places.forEach((p, i) => (rows[p.row] ??= []).push(cells[i]!));
  const dragged = cells[from]!;
  const source = rows[here.row]!;

  const swap = dropSwapsWith(spans, from, target, columns);
  if (target.kind === 'beside' && places[target.index]!.row === here.row) {
    // inside its own row only the order changes
    source.splice(source.indexOf(dragged), 1);
    const at = source.indexOf(cells[target.index]!) + (target.side === 'after' ? 1 : 0);
    source.splice(at, 0, dragged);
  } else if (swap !== null) {
    const other = cells[swap]!;
    const row = rows[places[swap]!.row]!;
    row[row.indexOf(other)] = dragged;
    source[source.indexOf(dragged)] = other;
    [dragged.span, other.span] = [other.span, dragged.span];
  } else {
    // alone in its row already: a row of its own right there is where it is
    if (
      target.kind === 'row' &&
      source.length === 1 &&
      (target.row === here.row || target.row === here.row + 1)
    )
      return same;
    source.splice(source.indexOf(dragged), 1);
    fillRow(source);
    if (target.kind === 'row') {
      dragged.span = FULL_COLUMNS;
      rows.splice(Math.min(Math.max(0, target.row), rows.length), 0, [dragged]);
    } else {
      const row = rows[places[target.index]!.row]!;
      const at = row.indexOf(cells[target.index]!) + (target.side === 'after' ? 1 : 0);
      row.splice(at, 0, dragged);
      fillRow(row, dragged);
    }
  }

  // A row with a gap must not pull up a widget of the next row that fits there now.
  const kept = rows.filter((row) => row.length > 0);
  kept.forEach((row, i) => {
    const next = kept[i + 1]?.[0];
    const taken = row.reduce((sum, cell) => sum + cell.span, 0);
    if (next && taken + next.span <= FULL_COLUMNS) fillRow(row);
  });
  const flat = kept.flat();
  return { list: flat.map((c) => c.item), spans: flat.map((c) => c.span as DashboardSpan) };
}
