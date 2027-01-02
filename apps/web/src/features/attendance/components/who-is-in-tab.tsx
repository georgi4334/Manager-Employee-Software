import { addDays, TEAM_WEEKS_AHEAD, weekStartOf } from '@intime/contracts';
import { Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SkeletonCard, SkeletonGroup } from '@/components/ui/skeleton';
import { WeekNav } from '@/components/ui/week-nav';
import { useLoadMore } from '@/hooks/use-load-more';
import { useMediaQuery } from '@/hooks/use-media-query';
import { usePermission } from '@/lib/authorization';
import { formatDay } from '@/utils/format';
import { useTeamWeek } from '../api/get-team-week';
import { useAttendanceErrors } from '../hooks/use-attendance-errors';
import { MyWeek } from './my-week';
import { TeamWeekDay } from './team-week-day';
import { TeamWeekTable } from './team-week-table';

/** Who is in, who is away (docs/adr/0056-who-is-in.md): my week on top, my team below, this week and the next four. */
export function WhoIsInTab({ today }: { today: string }) {
  const { t, i18n } = useTranslation('attendance');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useAttendanceErrors();
  const first = weekStartOf(today);
  const [from, setFrom] = useState(first);
  // Left open over the weekend, the page must not stay in a week that nobody can see any more.
  const week = from < first ? first : from;
  const query = useTeamWeek(week);
  const everyone = usePermission('attendance.view', 'all');
  const pages = query.data?.pages ?? [];
  const data = pages[0];
  // a working weekend needs room for more columns
  const wide = useMediaQuery(`(min-width: ${(data?.days.length ?? 5) > 5 ? 80 : 64}rem)`);
  const people = pages.flatMap((page) => page.items);
  const canLoad = Boolean(query.hasNextPage) && !query.isFetching && !query.isFetchNextPageError;
  const sentinel = useLoadMore<HTMLDivElement>(() => {
    if (canLoad) void query.fetchNextPage();
  }, canLoad);
  const title = t(everyone ? 'week.everyone' : 'week.team');
  const Team = wide ? TeamWeekTable : TeamWeekDay;

  return (
    <div className="space-y-4">
      <WeekNav
        title={t('week.of', { date: formatDay(week, language) })}
        previousLabel={t('week.previous')}
        nextLabel={t('week.next')}
        currentLabel={t('week.thisWeek')}
        isCurrent={week === first}
        isFirst={week === first}
        isLast={week >= addDays(first, TEAM_WEEKS_AHEAD * 7)}
        onPrevious={() => setFrom(addDays(week, -7))}
        onNext={() => setFrom(addDays(week, 7))}
        onCurrent={() => setFrom(first)}
      />
      {query.isPending && (
        <SkeletonGroup label={t('week.loading')} className="space-y-4">
          <SkeletonCard rows={2} />
          <SkeletonCard rows={4} />
        </SkeletonGroup>
      )}
      {query.isError && !query.isFetchNextPageError && (
        <Card className="space-y-3 text-center">
          <Alert tone="danger">{errors.apiError(query.error)}</Alert>
          <Button onClick={() => void query.refetch()}>{t('week.retry')}</Button>
        </Card>
      )}
      {data && !(query.isError && !query.isFetchNextPageError) && (
        <div
          className="space-y-4 transition-opacity aria-busy:opacity-60"
          aria-busy={query.isPlaceholderData}
          // the days of the week before must not be changed by mistake
          inert={query.isPlaceholderData}
        >
          {data.me && <MyWeek me={data.me} />}
          <section aria-label={title} className="space-y-3">
            <h3 className="font-semibold">{title}</h3>
            {data.total === 0 ? (
              <Card className="flex flex-col items-center gap-2 py-8 text-center">
                <Users className="size-8 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">{t('week.empty')}</p>
              </Card>
            ) : (
              <Team
                label={title}
                days={data.days}
                today={data.today}
                people={people}
                counts={data.counts}
              />
            )}
            <div ref={sentinel} aria-hidden="true" />
            {query.isFetchNextPageError && (
              <Alert tone="danger">{errors.apiError(query.error)}</Alert>
            )}
            {query.hasNextPage && (
              <div className="flex flex-col items-center gap-1">
                <Button
                  variant="secondary"
                  disabled={query.isFetching}
                  onClick={() => void query.fetchNextPage()}
                >
                  {t('week.loadMore')}
                </Button>
                <p className="text-xs text-muted-foreground">
                  {t('week.shown', { shown: people.length, total: data.total })}
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
