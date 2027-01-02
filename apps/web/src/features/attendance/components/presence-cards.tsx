import {
  PRESENCE_SORTS,
  attendanceDayLevel,
  attendanceTarget,
  type PresenceItem,
  type PresencePage,
  type PresenceSort,
} from '@intime/contracts';
import { CalendarDays, CircleDashed } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TargetBar } from '@/components/ui/progress';
import { SkeletonCard, SkeletonGroup } from '@/components/ui/skeleton';
import { useLoadMore } from '@/hooks/use-load-more';
import { cn } from '@/utils/cn';
import { usePresencePage } from '../api/get-presence-page';
import { useAttendanceErrors } from '../hooks/use-attendance-errors';
import { LEVEL_STYLE, LevelPill } from './day-progress';
import { MODE_ICON, useDuration } from './record-row';
import { SortSelect } from './sort-select';

/** Cards per request, like the day lists. */
const PAGE = 10;
const STATES = ['working', 'done', 'leave', 'none'] as const;

/**
 * One colour per state across the card: the ring around the initials and the pill. Working is solid blue
 * like the in-progress line; leave is outlined blue; done follows the day's level; nothing recorded stays neutral.
 */
const STATE_STYLE = {
  working: {
    ring: 'ring-info',
    pill: 'border-info bg-info text-info-foreground',
  },
  done: {
    ring: 'ring-success',
    pill: 'border-border bg-secondary text-secondary-foreground',
  },
  leave: { ring: 'ring-info/50', pill: 'border-info/40 text-info' },
  none: {
    ring: 'ring-border',
    pill: 'border-border text-muted-foreground',
  },
} as const;

/** Who is in today: the count per state, a sort, and the cards ten at a time while scrolling (ADR 0009). */
export function PresenceSection() {
  const { t } = useTranslation('attendance');
  const errors = useAttendanceErrors();
  const [sort, setSort] = useState<PresenceSort>('status');
  const list = usePresencePage(sort, PAGE);
  const pages = list.data?.pages ?? [];
  const first = pages[0];
  const items = pages.flatMap((p) => p.items);
  const loadingMore = list.isFetchingNextPage;
  const canLoad = Boolean(list.hasNextPage) && !list.isFetching && !list.isFetchNextPageError;
  const sentinel = useLoadMore<HTMLDivElement>(() => {
    if (canLoad) void list.fetchNextPage();
  }, canLoad);

  return (
    <div className="space-y-3">
      <h2 className="text-base font-semibold">{t('team.today')}</h2>
      {list.isError && !list.isFetchNextPageError && (
        <Alert tone="danger">{errors.apiError(list.error)}</Alert>
      )}
      {list.isPending && (
        <SkeletonGroup label={t('team.loading')} className="grid gap-3 md:grid-cols-2">
          <SkeletonCard rows={3} />
          <SkeletonCard rows={3} />
        </SkeletonGroup>
      )}
      {first && first.total === 0 && (
        <Card>
          <p className="text-center text-sm text-muted-foreground">{t('team.empty')}</p>
        </Card>
      )}
      {first && first.total > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StateCounts counts={first.counts} />
            <SortSelect value={sort} options={PRESENCE_SORTS} onChange={setSort} />
          </div>
          {/* one column as wide as the screen, or a long name would stretch all cards */}
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-label={t('team.today')}>
            {items.map((item) => (
              <PresenceCard
                key={item.employee.id}
                item={item}
                target={attendanceTarget(first.date)}
              />
            ))}
          </ul>
          <div ref={sentinel} aria-hidden="true" />
          {loadingMore && (
            <SkeletonGroup label={t('team.loadingMore')} className="grid gap-3 md:grid-cols-2">
              <SkeletonCard rows={3} />
              <SkeletonCard rows={3} />
            </SkeletonGroup>
          )}
          {list.isFetchNextPageError && <Alert tone="danger">{errors.apiError(list.error)}</Alert>}
          {list.hasNextPage ? (
            <div className="flex flex-col items-center gap-1 pt-1">
              <Button
                variant="secondary"
                onClick={() => void list.fetchNextPage()}
                disabled={loadingMore}
              >
                {t('team.loadMore')}
              </Button>
              <p className="text-xs text-muted-foreground">
                {t('team.shown', { shown: items.length, total: first.total })}
              </p>
            </div>
          ) : (
            first.total > PAGE && (
              <p className="pt-1 text-center text-sm text-muted-foreground">
                {t('team.allShown', { count: first.total })}
              </p>
            )
          )}
        </>
      )}
    </div>
  );
}

/** "3 working · 2 done · …" over everybody in scope, not only the loaded cards. */
function StateCounts({ counts }: { counts: PresencePage['counts'] }) {
  const { t } = useTranslation('attendance');
  return (
    <ul aria-label={t('team.counts')} className="flex flex-wrap gap-2">
      {STATES.filter((state) => counts[state] > 0).map((state) => (
        <li
          key={state}
          className={cn(
            'flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium',
            STATE_STYLE[state].pill,
          )}
        >
          <span className="tabular-nums">{counts[state]}</span>
          <span>{t(`state.${state}`)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * One person today. The state is written in a pill and repeated by the ring around the initials; a recorded day shows
 * the hours large, the 8-hour bar and what is left or over in words.
 */
function PresenceCard({ item, target }: { item: PresenceItem; target: number }) {
  const { t } = useTranslation('attendance');
  const duration = useDuration();
  const { employee, state } = item;
  const recorded = state === 'working' || state === 'done';
  const level = attendanceDayLevel(item.minutes, { open: state === 'working', target });
  const style = STATE_STYLE[state];
  const ModeIcon = item.mode ? MODE_ICON[item.mode] : null;
  const left = target - item.minutes;
  const percent = target > 0 ? Math.round((item.minutes / target) * 100) : null;
  return (
    <li className="space-y-3 rounded-xl glass p-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'grid size-11 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground ring-2 ring-offset-2 ring-offset-surface',
            style.ring,
          )}
        >
          {`${employee.firstName.charAt(0)}${employee.lastName.charAt(0)}`.toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {employee.firstName} {employee.lastName}
          </p>
          <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
            {state === 'leave' && <CalendarDays className="size-4" aria-hidden="true" />}
            {state === 'none' && <CircleDashed className="size-4" aria-hidden="true" />}
            {ModeIcon && <ModeIcon className="size-4" aria-hidden="true" />}
            {state === 'working' && item.since
              ? t('team.sinceMode', {
                  start: item.since,
                  mode: item.mode ? t(`mode.${item.mode}`) : '',
                })
              : state === 'done' && item.mode
                ? t(`mode.${item.mode}`)
                : state === 'leave'
                  ? t('team.onLeaveToday')
                  : state === 'none'
                    ? t('team.nothingYet')
                    : ''}
          </p>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
            style.pill,
          )}
        >
          {t(`state.${state}`)}
        </span>
      </div>
      {recorded && (
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <p>
              <span className="text-2xl font-semibold tabular-nums">{duration(item.minutes)}</span>{' '}
              <span className="text-sm text-muted-foreground">
                {target > 0 ? t('team.ofTarget', { target: duration(target) }) : t('team.dayOff')}
              </span>
            </p>
            {percent !== null && (
              <span className={cn('text-sm font-semibold tabular-nums', LEVEL_TEXT[level])}>
                {t('team.percent', { percent })}
              </span>
            )}
          </div>
          <TargetBar value={item.minutes} target={target} tone={LEVEL_STYLE[level].bar} />
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">
              {state === 'working'
                ? t('team.finishedSoFar')
                : target === 0
                  ? ''
                  : left > 0
                    ? t('missing', { duration: duration(left) })
                    : left < 0
                      ? t('overBy', { duration: duration(-left) })
                      : t('team.exactly')}
            </span>
            {state === 'done' && <LevelPill level={level} />}
          </div>
        </div>
      )}
    </li>
  );
}

const LEVEL_TEXT = {
  in_progress: 'text-info',
  short: 'text-danger',
  almost: 'text-warning',
  complete: 'text-success',
  over: 'text-overtime',
} as const;
