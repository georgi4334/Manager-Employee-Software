import type { CalendarItem } from './items';

export const DAY_MINUTES = 24 * 60;
/** How high an hour is drawn. */
export const HOUR_PX = 60;

export const minutesOf = (time: string): number => {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return h * 60 + m;
};

export interface Segment {
  item: CalendarItem;
  /** Minutes after midnight, local. */
  start: number;
  end: number;
  /** Side-by-side position among overlapping segments. */
  lane: number;
  lanes: number;
}

/** The part of a timed item that falls on one day (an event over midnight is cut per day). */
export function segmentOf(item: CalendarItem, date: string): { start: number; end: number } | null {
  if (item.allDay || !item.startTime || !item.endTime) return null;
  if (date < item.startDate || date > item.endDate) return null;
  const start = date === item.startDate ? minutesOf(item.startTime) : 0;
  const end = date === item.endDate ? minutesOf(item.endTime) : DAY_MINUTES;
  if (end <= start)
    return date === item.startDate ? { start, end: Math.min(start + 15, DAY_MINUTES) } : null;
  return { start, end };
}

/**
 * Places the timed items of one day: overlapping ones share the width (each cluster of
 * overlaps gets as many lanes as it needs at most), others take the full width.
 */
export function layoutDay(items: readonly CalendarItem[], date: string): Segment[] {
  const parts = items
    .map((item) => ({ item, part: segmentOf(item, date) }))
    .filter(
      (x): x is { item: CalendarItem; part: { start: number; end: number } } => x.part !== null,
    )
    .map(({ item, part }) => ({ item, ...part }))
    .sort((a, b) => a.start - b.start || b.end - a.end || a.item.key.localeCompare(b.item.key));

  const result: Segment[] = [];
  let cluster: Segment[] = [];
  let clusterEnd = -1;
  let laneEnds: number[] = [];
  const close = () => {
    const lanes = laneEnds.length;
    for (const segment of cluster) segment.lanes = lanes;
    result.push(...cluster);
    cluster = [];
    laneEnds = [];
  };
  for (const part of parts) {
    if (cluster.length > 0 && part.start >= clusterEnd) close();
    let lane = laneEnds.findIndex((end) => end <= part.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(part.end);
    } else {
      laneEnds[lane] = part.end;
    }
    cluster.push({ ...part, lane, lanes: 1 });
    clusterEnd = Math.max(cluster.length === 1 ? part.end : clusterEnd, part.end);
  }
  if (cluster.length > 0) close();
  return result;
}

/** An all-day item as one bar over the shown days it covers. */
export interface Span {
  item: CalendarItem;
  /** Index of the first and last shown day it covers. */
  from: number;
  to: number;
  /** Its row among the bars. */
  lane: number;
  /** It began before, or goes on after, the shown days. */
  before: boolean;
  after: boolean;
}

/** Stacks the all-day items of the shown days: earlier and longer ones on top, each in the first free row. */
export function layoutSpans(items: readonly CalendarItem[], days: readonly string[]): Span[] {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) return [];
  const laneEnds: number[] = [];
  return items
    .filter((item) => item.allDay && item.startDate <= last && item.endDate >= first)
    .map((item) => ({
      item,
      from: Math.max(0, days.indexOf(item.startDate)),
      to: item.endDate > last ? days.length - 1 : days.indexOf(item.endDate),
      before: item.startDate < first,
      after: item.endDate > last,
    }))
    .sort((a, b) => a.from - b.from || b.to - a.to || a.item.key.localeCompare(b.item.key))
    .map((span) => {
      let lane = laneEnds.findIndex((end) => end < span.from);
      if (lane === -1) lane = laneEnds.length;
      laneEnds[lane] = span.to;
      return { ...span, lane };
    });
}

/** Rows the closed all-day section takes at most. */
const CLOSED_ROWS = 2;

/** What the all-day section draws: closed, one row of bars and a count per day once two rows do not hold them all. */
export function spanRows(
  spans: readonly Span[],
  dayCount: number,
  open: boolean,
): { shown: Span[]; hidden: number[]; rows: number; folds: boolean } {
  const lanes = Math.max(1, ...spans.map((span) => span.lane + 1));
  const folds = lanes > CLOSED_ROWS;
  const bars = folds && !open ? CLOSED_ROWS - 1 : lanes;
  return {
    shown: spans.filter((span) => span.lane < bars),
    hidden: Array.from(
      { length: dayCount },
      (_, day) => spans.filter((s) => s.lane >= bars && s.from <= day && day <= s.to).length,
    ),
    rows: folds && !open ? CLOSED_ROWS : lanes,
    folds,
  };
}

/** Saturday or Sunday. */
export const isWeekend = (date: string): boolean => {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
};
