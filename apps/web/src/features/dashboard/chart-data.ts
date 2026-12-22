/**
 * Pure data shaping for the dashboard charts (docs/adr/0045-dashboard-charts.md). No React, no formatting: the widgets
 * turn the results into text.
 */

/** The categorical slots in their fixed order (`--chart-1 … --chart-7`); `--chart-8` is the neutral "other". */
export const CHART_SLOTS = 7;
export const OTHER_SLOT = 8;

export interface Part {
  key: string;
  value: number;
}

/**
 * Whole percentages that add up to exactly 100 (largest remainder), so a legend never reads 33 + 33 + 33. All zero
 * gives all zero.
 */
export function shares(values: readonly number[]): number[] {
  const clean = values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const total = clean.reduce((sum, v) => sum + v, 0);
  if (total === 0) return clean.map(() => 0);
  const exact = clean.map((v) => (v / total) * 100);
  const floors = exact.map(Math.floor);
  let left = 100 - floors.reduce((sum, v) => sum + v, 0);
  const order = exact
    .map((v, i) => ({ i, rest: v - Math.floor(v) }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    if (clean[i]! > 0) {
      floors[i]! += 1;
      left -= 1;
    }
  }
  return floors;
}

/**
 * Keeps the `max - 1` largest parts (in their original order) and folds the rest into one `other` part, so no chart ever
 * needs an eighth hue. With `max` parts or fewer nothing is folded; zero parts are dropped.
 */
export function foldOthers<T extends Part>(
  parts: readonly T[],
  max: number,
): { parts: T[]; other: number } {
  const shown = parts.filter((p) => p.value > 0);
  if (shown.length <= max) return { parts: shown, other: 0 };
  const keep = new Set(
    [...shown]
      .sort((a, b) => b.value - a.value)
      .slice(0, Math.max(0, max - 1))
      .map((p) => p.key),
  );
  return {
    parts: shown.filter((p) => keep.has(p.key)),
    other: shown.filter((p) => !keep.has(p.key)).reduce((sum, p) => sum + p.value, 0),
  };
}

/** The colour slot of an entity: by its position in a stable list (never by rank), `OTHER_SLOT` past the last slot. */
export function slotOf(index: number): number {
  return index >= 0 && index < CHART_SLOTS ? index + 1 : OTHER_SLOT;
}

/** The mean of the values, 0 for none. */
export function average(values: readonly number[]): number {
  return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0;
}

/** A round top for a value axis: 1, 2, 2.5, 5 or 10 times a power of ten, at least the largest value (and the target). */
export function niceMax(values: readonly number[], target = 0): number {
  const top = Math.max(target, ...values, 0);
  if (top <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(top));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * power >= top) return step * power;
  return 10 * power;
}

/** A value as a share of the axis top, 0–100. */
export const percentOf = (value: number, max: number): number =>
  max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;

export interface DateRange {
  from: string;
  to: string;
}

/** `YYYY-MM-DD` dates are compared as text; the timeline works in whole days. */
function dayIndex(day: string, days: readonly string[]): number {
  return days.indexOf(day);
}

/**
 * Where date ranges fall on a row of days: first and last column (inclusive, 0-based), clipped to the shown days.
 * Ranges outside the days are dropped; overlapping ranges of one lane stay separate entries.
 */
export function timelineSpans(
  ranges: readonly DateRange[],
  days: readonly string[],
): { start: number; end: number; clippedStart: boolean; clippedEnd: boolean }[] {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) return [];
  return ranges
    .filter((r) => r.from <= last && r.to >= first && r.from <= r.to)
    .map((r) => {
      const from = r.from < first ? first : r.from;
      const to = r.to > last ? last : r.to;
      return {
        start: dayIndex(from, days),
        end: dayIndex(to, days),
        clippedStart: r.from < first,
        clippedEnd: r.to > last,
      };
    })
    .filter((s) => s.start >= 0 && s.end >= s.start)
    .sort((a, b) => a.start - b.start);
}

/** Groups items into lanes by a key, keeping the first-seen order of the keys. */
export function lanesBy<T>(
  items: readonly T[],
  key: (item: T) => string,
): { key: string; items: T[] }[] {
  const lanes = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const lane = lanes.get(k);
    if (lane) lane.push(item);
    else lanes.set(k, [item]);
  }
  return [...lanes].map(([k, list]) => ({ key: k, items: list }));
}

export type HeatLevel = 'off' | 'leave' | 'free' | 'busy' | 'full' | 'over';

/** The heatmap cell of a person-day, from contracts' day status (`dayStatus`): leave and days off stay quiet. */
export function heatLevel(status: string): HeatLevel {
  switch (status) {
    case 'leave':
    case 'partly_leave':
      return 'leave';
    case 'free':
    case 'busy':
    case 'full':
    case 'over':
      return status;
    default:
      return 'off';
  }
}

export interface PieArc {
  /** Position of the value in the input (so slices keep their entity's slot). */
  index: number;
  /** Degrees clockwise from 12 o'clock. */
  start: number;
  end: number;
  /** SVG path on a 100 × 100 view box centred at 50,50 with radius 50 (a ring segment when there is a hole). */
  path: string;
}

const point = (degrees: number, r = 50) => {
  const rad = ((degrees - 90) * Math.PI) / 180;
  return `${(50 + r * Math.cos(rad)).toFixed(3)} ${(50 + r * Math.sin(rad)).toFixed(3)}`;
};

/** The full ring (or disc without a hole); drawn with `fill-rule="evenodd"` so the hole stays open. */
export function ringPath(hole = 0): string {
  const disc = 'M 50 0 A 50 50 0 1 1 50 100 A 50 50 0 1 1 50 0 Z';
  const r = Math.round(50 * clampHole(hole) * 1000) / 1000;
  return r > 0
    ? `${disc} M 50 ${50 - r} A ${r} ${r} 0 1 0 50 ${50 + r} A ${r} ${r} 0 1 0 50 ${50 - r} Z`
    : disc;
}

const clampHole = (hole: number) => (Number.isFinite(hole) ? Math.min(0.7, Math.max(0, hole)) : 0);

/**
 * Slices of one whole, clockwise from 12 o'clock in the given order (docs/adr/0045: a pie or donut only for at most
 * 3 parts). `hole` (0–0.7 of the radius) makes ring segments. Zero and negative values get no slice; a single slice is
 * the full circle (ring); the angles add up to 360.
 */
export function pieArcs(values: readonly number[], hole = 0): PieArc[] {
  const total = values.reduce((sum, v) => sum + Math.max(0, v), 0);
  if (total <= 0) return [];
  const shown = values.flatMap((value, index) => (value > 0 ? [{ value, index }] : []));
  if (shown.length === 1) {
    return [{ index: shown[0]!.index, start: 0, end: 360, path: ringPath(hole) }];
  }
  const inner = Math.round(50 * clampHole(hole) * 1000) / 1000;
  let at = 0;
  return shown.map(({ value, index }, i) => {
    const start = at;
    const end = i === shown.length - 1 ? 360 : at + (value / total) * 360;
    at = end;
    const large = end - start > 180 ? 1 : 0;
    const path =
      inner > 0
        ? `M ${point(start)} A 50 50 0 ${large} 1 ${point(end)} L ${point(end, inner)} A ${inner} ${inner} 0 ${large} 0 ${point(start, inner)} Z`
        : `M 50 50 L ${point(start)} A 50 50 0 ${large} 1 ${point(end)} Z`;
    return { index, start, end, path };
  });
}

export type DueChip =
  | { kind: 'none' }
  | { kind: 'overdue'; days: number }
  | { kind: 'today' }
  | { kind: 'tomorrow' }
  | { kind: 'date'; date: string };

const dayNumber = (date: string) =>
  Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 864e5;

/** How a task's due date reads next to "today" (both `YYYY-MM-DD` in the workspace time zone). */
export function dueChip(dueDate: string | null, today: string): DueChip {
  if (!dueDate) return { kind: 'none' };
  const diff = dayNumber(dueDate) - dayNumber(today);
  if (diff < 0) return { kind: 'overdue', days: -diff };
  if (diff === 0) return { kind: 'today' };
  if (diff === 1) return { kind: 'tomorrow' };
  return { kind: 'date', date: dueDate };
}

/** Sort key for "next due": overdue and soonest first, undated last. */
export const byDueDate = <T extends { dueDate: string | null }>(a: T, b: T): number =>
  (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31');

/* ---------- figure cards ---------- */

export interface PresenceSplit {
  working: number;
  done: number;
  leave: number;
  none: number;
  /** In today (working or done for the day). */
  in: number;
  /** Where the people who are in today work, by mode; records without a mode are left out. */
  modes: { office: number; remote: number; field: number };
}

/** Counts of today's presence list by state, and by work mode for the people who are in. */
export function presenceSplit(
  items: readonly { state: string; mode: string | null }[],
): PresenceSplit {
  const split: PresenceSplit = {
    working: 0,
    done: 0,
    leave: 0,
    none: 0,
    in: 0,
    modes: { office: 0, remote: 0, field: 0 },
  };
  for (const item of items) {
    if (item.state === 'working' || item.state === 'done') {
      split[item.state] += 1;
      split.in += 1;
      if (item.mode === 'office' || item.mode === 'remote' || item.mode === 'field') {
        split.modes[item.mode] += 1;
      }
    } else if (item.state === 'leave') split.leave += 1;
    else split.none += 1;
  }
  return split;
}

/** Days a request has waited: under 2, 2 to 5, more than 5 (the last one is the one to act on). */
export const WAIT_BUCKETS = ['fresh', 'waiting', 'late'] as const;
export type WaitBucket = (typeof WAIT_BUCKETS)[number];

export const waitBucket = (days: number): WaitBucket =>
  days < 2 ? 'fresh' : days <= 5 ? 'waiting' : 'late';

export interface ApprovalUrgency {
  /** Requests whose leave starts within the next 7 days (or already started). */
  soon: number;
  /** Whole days the oldest request has waited; null without requests. */
  oldestDays: number | null;
  buckets: Record<WaitBucket, number>;
}

/** How urgent the pending requests are: starting soon, and how long they have waited (`now` in ms). */
export function approvalUrgency(
  requests: readonly { startDate: string; createdAt: string }[],
  today: string,
  now: number,
): ApprovalUrgency {
  const buckets: Record<WaitBucket, number> = { fresh: 0, waiting: 0, late: 0 };
  let soon = 0;
  let oldestDays: number | null = null;
  for (const r of requests) {
    if (dayNumber(r.startDate) - dayNumber(today) <= 7) soon += 1;
    const created = Date.parse(r.createdAt);
    const days = Number.isFinite(created) ? Math.max(0, Math.floor((now - created) / 864e5)) : 0;
    buckets[waitBucket(days)] += 1;
    oldestDays = Math.max(oldestDays ?? 0, days);
  }
  return { soon, oldestDays, buckets };
}

export interface WeekPace {
  /** The week's target: the days' targets summed (8 hours a weekday). */
  target: number;
  /** What the days before today add up to; today still counts as open. */
  expected: number;
  onPace: boolean;
}

/** Logged time against the week so far (informational: nothing is required or approved here). */
export function weekPace(
  total: number,
  days: readonly { date: string; target: number }[],
  today: string,
): WeekPace {
  const target = days.reduce((sum, d) => sum + d.target, 0);
  const expected = days.filter((d) => d.date < today).reduce((sum, d) => sum + d.target, 0);
  return { target, expected, onPace: total >= expected };
}

export interface WorkdayLoad {
  date: string;
  planned: number;
  available: number;
  /** Planned as a whole percent of available; 0 when nothing is available. */
  percent: number;
}

const isWeekend = (date: string) => {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
};

/**
 * Planned against available time per day, summed over the people; weekends are left out unless somebody works then.
 * Days come from the first person's list (the capacity answer gives everybody the same days).
 */
export function workdayLoad(
  people: readonly {
    days: readonly { date: string; plannedMinutes: number; availableMinutes: number }[];
  }[],
): WorkdayLoad[] {
  const dates = people[0]?.days.map((d) => d.date) ?? [];
  return dates.flatMap((date, i) => {
    const planned = people.reduce((sum, p) => sum + (p.days[i]?.plannedMinutes ?? 0), 0);
    const available = people.reduce((sum, p) => sum + (p.days[i]?.availableMinutes ?? 0), 0);
    if (isWeekend(date) && available === 0) return [];
    const percent = available > 0 ? Math.round((planned / available) * 100) : 0;
    return [{ date, planned, available, percent }];
  });
}
