import {
  addDays,
  type Compare,
  type CompareFlag,
  type TimeEntry,
  type TimeWeek,
} from '@intime/contracts';

export interface SheetDay {
  date: string;
  entries: TimeEntry[];
  logged: number;
  /** Minutes present; null when the comparison is not available. */
  present: number | null;
  onLeave: boolean;
  openRecord: boolean;
  flag: CompareFlag;
}

/** One row per day: what was logged and, when offered, how long the person was present. Empty weekend days are left out. */
export function sheetDays(
  week: Pick<TimeWeek, 'weekStart' | 'entries'>,
  compare?: Pick<Compare, 'days'>,
): SheetDay[] {
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(week.weekStart, index);
    const entries = week.entries.filter((e) => e.workDate === date);
    const presence = compare?.days.find((d) => d.date === date);
    return {
      date,
      entries,
      logged: entries.reduce((sum, e) => sum + (e.minutes ?? 0), 0),
      present: compare ? (presence?.attendanceMinutes ?? 0) : null,
      onLeave: presence?.onLeave ?? false,
      openRecord: presence?.openRecord ?? false,
      flag: presence?.flag ?? 'none',
    };
  }).filter(
    (d, index) => index < 5 || d.entries.length > 0 || d.present || d.onLeave || d.openRecord,
  );
}
