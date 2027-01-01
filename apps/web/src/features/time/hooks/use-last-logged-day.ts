import { addDays, type TimeWeek } from '@intime/contracts';
import { useWeek } from '../api/get-week';
import { lastLoggedDay, type LoggedDay } from '../utils/recent-work';

/**
 * The last day with hours before `date`, in the same week or the one before it. The week before is asked for only when
 * it is needed, which is mostly on a Monday.
 */
export function useLastLoggedDay(week: TimeWeek, date: string, enabled: boolean): LoggedDay | null {
  const inWeek = enabled ? lastLoggedDay(week, date) : null;
  const before = useWeek(addDays(week.weekStart, -7), enabled && !inWeek);
  if (!enabled) return null;
  return inWeek ?? (before.data ? lastLoggedDay(before.data, date) : null);
}
