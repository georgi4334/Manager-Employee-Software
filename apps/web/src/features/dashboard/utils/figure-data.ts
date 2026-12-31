/** What the figure cards and the task list say (docs/adr/0045-dashboard-charts.md). Pure, without texts. */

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
