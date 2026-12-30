import type { AttendanceSort } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SkeletonCard, SkeletonGroup } from '@/components/ui/skeleton';
import { useLoadMore } from '@/hooks/use-load-more';
import type { useAttendanceDays } from '../api/get-attendance-days';
import { useAttendanceErrors } from '../hooks/use-attendance-errors';
import { DayCard } from './day-card';
import { SortSelect } from './sort-select';

/**
 * The days of a period as the server pages them: a sort, the cards loaded so far, the next page when the end of the
 * list nears the screen or on "Load more days", skeletons while it loads and how many are shown.
 */
export function PagedDays({
  list,
  label,
  sort,
  sorts,
  onSort,
  showEmployee = false,
}: {
  list: ReturnType<typeof useAttendanceDays>;
  label: string;
  sort: AttendanceSort;
  sorts: readonly AttendanceSort[];
  onSort: (sort: AttendanceSort) => void;
  showEmployee?: boolean;
}) {
  const { t } = useTranslation('attendance');
  const errors = useAttendanceErrors();
  const pages = list.data?.pages ?? [];
  const days = pages.flatMap((p) => p.items);
  const total = pages[0]?.total ?? 0;
  const loadingMore = list.isFetchingNextPage;
  const canLoad = Boolean(list.hasNextPage) && !list.isFetching && !list.isFetchNextPageError;
  const sentinel = useLoadMore<HTMLDivElement>(() => {
    if (canLoad) void list.fetchNextPage();
  }, canLoad);

  return (
    <>
      <div className="flex justify-end">
        <SortSelect value={sort} options={sorts} onChange={onSort} />
      </div>
      <ul className="space-y-3" aria-label={label}>
        {days.map((day) => (
          <DayCard key={day.key} day={day} showEmployee={showEmployee} />
        ))}
      </ul>
      <div ref={sentinel} aria-hidden="true" />
      {loadingMore && (
        <SkeletonGroup label={t('history.loadingMore')} className="space-y-3">
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
        </SkeletonGroup>
      )}
      {list.isFetchNextPageError && <Alert tone="danger">{errors.apiError(list.error)}</Alert>}
      {list.hasNextPage ? (
        <div className="flex flex-col items-center gap-1 pt-1">
          <Button
            variant="secondary"
            onClick={() => void list.fetchNextPage()}
            disabled={list.isFetching}
          >
            {t('history.loadMore')}
          </Button>
          <p className="text-xs text-muted-foreground">
            {t('history.shown', { shown: days.length, total })}
          </p>
        </div>
      ) : (
        <p className="pt-1 text-center text-sm text-muted-foreground">
          {t('history.allShown', { count: total })}
        </p>
      )}
    </>
  );
}
