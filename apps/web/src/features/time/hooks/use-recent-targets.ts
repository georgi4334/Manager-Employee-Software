import { addDays, weekStartOf } from '@intime/contracts';
import { useToday } from '@/hooks/use-today';
import { useWeek } from '../api/get-week';
import { recentTargets } from '../utils/recent-work';

const SHOWN = 3;

/**
 * What the person worked on last, to start the timer on again. The week before is asked for only when this one has too
 * little to offer, which is mostly on a Monday.
 */
export function useRecentTargets(enabled: boolean) {
  const weekStart = weekStartOf(useToday());
  const current = useWeek(weekStart, enabled);
  const fromCurrent = current.data ? recentTargets([current.data], SHOWN) : [];
  const needsMore = enabled && current.isSuccess && fromCurrent.length < SHOWN;
  const before = useWeek(addDays(weekStart, -7), needsMore);
  return {
    targets:
      current.data && before.data && needsMore
        ? recentTargets([current.data, before.data], SHOWN)
        : fromCurrent,
    loading: enabled && (current.isPending || (needsMore && before.isPending)),
  };
}
