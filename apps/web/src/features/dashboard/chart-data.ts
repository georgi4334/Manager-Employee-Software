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
  /** SVG path on a 100 × 100 view box centred at 50,50 with radius 50. */
  path: string;
}

const point = (degrees: number, r = 50) => {
  const rad = ((degrees - 90) * Math.PI) / 180;
  return `${(50 + r * Math.cos(rad)).toFixed(3)} ${(50 + r * Math.sin(rad)).toFixed(3)}`;
};

/**
 * Slices of one whole, clockwise from 12 o'clock in the given order (docs/adr/0045: a pie only for at most 3 parts).
 * Zero and negative values get no slice; a single slice is the full circle; the angles add up to 360.
 */
export function pieArcs(values: readonly number[]): PieArc[] {
  const total = values.reduce((sum, v) => sum + Math.max(0, v), 0);
  if (total <= 0) return [];
  const shown = values.flatMap((value, index) => (value > 0 ? [{ value, index }] : []));
  if (shown.length === 1) {
    return [
      {
        index: shown[0]!.index,
        start: 0,
        end: 360,
        path: 'M 50 0 A 50 50 0 1 1 50 100 A 50 50 0 1 1 50 0 Z',
      },
    ];
  }
  let at = 0;
  return shown.map(({ value, index }, i) => {
    const start = at;
    const end = i === shown.length - 1 ? 360 : at + (value / total) * 360;
    at = end;
    const large = end - start > 180 ? 1 : 0;
    return {
      index,
      start,
      end,
      path: `M 50 50 L ${point(start)} A 50 50 0 ${large} 1 ${point(end)} Z`,
    };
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
