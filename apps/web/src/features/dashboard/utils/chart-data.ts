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
