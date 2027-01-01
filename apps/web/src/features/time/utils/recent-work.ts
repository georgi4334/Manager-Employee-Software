import type { TimeEntry, TimeWeek } from '@intime/contracts';

type Week = Pick<TimeWeek, 'entries'>;

/** Something the timer can be started on again. */
export type RecentTarget = Pick<TimeEntry, 'project' | 'task'>;

/**
 * The last different projects and tasks time was logged on, newest first. Takes the weeks newest first; the entries
 * inside a week come oldest first, as the API sends them. A running timer is not finished work, so it does not count.
 */
export function recentTargets(weeks: readonly Week[], max = 3): RecentTarget[] {
  const targets = new Map<string, RecentTarget>();
  for (const { entries } of weeks) {
    for (const { project, task, minutes } of [...entries].reverse()) {
      if (targets.size === max) return [...targets.values()];
      const key = `${project.id} ${task?.id ?? ''}`;
      if (minutes !== null && !targets.has(key)) targets.set(key, { project, task });
    }
  }
  return [...targets.values()];
}

/** A finished entry always has minutes. */
type FinishedEntry = TimeEntry & { minutes: number };

export interface LoggedDay {
  date: string;
  entries: FinishedEntry[];
  minutes: number;
}

/** The last day before `date` with finished entries, or `null` when the week has none. */
export function lastLoggedDay({ entries }: Week, date: string): LoggedDay | null {
  const earlier = entries.filter(
    (entry): entry is FinishedEntry => entry.minutes !== null && entry.workDate < date,
  );
  const last = earlier
    .map((entry) => entry.workDate)
    .sort()
    .at(-1);
  if (!last) return null;
  const ofDay = earlier.filter((entry) => entry.workDate === last);
  return {
    date: last,
    entries: ofDay,
    minutes: ofDay.reduce((sum, entry) => sum + entry.minutes, 0),
  };
}
