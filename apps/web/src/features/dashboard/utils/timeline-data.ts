/** Date ranges on a row of days, for `Timeline` (docs/adr/0045-dashboard-charts.md). Pure. */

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
