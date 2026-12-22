import { z } from 'zod';

/** Every widget the dashboard can show, one or more per menu feature (docs/adr/0034-dashboard.md). */
export const DASHBOARD_WIDGETS = [
  'stat_presence',
  'stat_approvals',
  'stat_hours',
  'stat_workload',
  'stat_tasks',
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
