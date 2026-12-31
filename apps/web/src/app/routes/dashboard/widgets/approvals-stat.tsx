import { Inbox, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useLeaveRequests } from '@/api/leave/get-leave-requests';
import { LEAVE_PARAMS } from '@/app/inbox/use-inbox';
import { paths } from '@/config/paths';
import { ChartValues } from '@/features/dashboard/components/charts/chart-values';
import { MiniColumns } from '@/features/dashboard/components/charts/mini-columns';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { approvalUrgency, WAIT_BUCKETS } from '@/features/dashboard/utils/figure-data';
import { useToday } from '@/hooks/use-today';
import { formatDay, formatNumber } from '@/utils/format';
import { Stat, fullName } from './stat-parts';
import { useLang } from './widget-parts';

const NEXT_BY_SPAN = { 1: 0, 2: 2, 3: 4, 4: 4 } as const;

export function ApprovalsStat() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  // the clock is read once per mount, so a render stays pure
  const [now] = useState(() => Date.now());
  // the inbox's own query: the same cache, so a decision anywhere updates both
  const query = useLeaveRequests(LEAVE_PARAMS);
  const pending = (query.data?.items ?? []).filter((r) => r.status === 'pending' && r.canApprove);
  const urgency = approvalUrgency(pending, today, now);
  const next = [...pending]
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, NEXT_BY_SPAN[span]);
  const range = (from: string, to: string) =>
    from === to
      ? formatDay(from, language, { day: 'numeric', month: 'short' })
      : t('widgets.stat_approvals.range', {
          from: formatDay(from, language, { day: 'numeric', month: 'short' }),
          to: formatDay(to, language, { day: 'numeric', month: 'short' }),
        });
  return (
    <Stat
      id="stat_approvals"
      icon={Inbox}
      tone="warning"
      to={paths.leave.getHref({ tab: 'approvals' })}
      query={query}
      value={formatNumber(pending.length, language)}
      note={
        pending.length > 0 ? t('widgets.stat_approvals.note') : t('widgets.stat_approvals.none')
      }
      chart={
        pending.length > 0 && (
          <>
            <div className="space-y-0.5 text-xs">
              {urgency.soon > 0 && (
                <p className="flex items-center gap-1 font-medium text-warning">
                  <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
                  {t('widgets.stat_approvals.soon', { count: urgency.soon })}
                </p>
              )}
              <p className="text-muted-foreground">
                {urgency.oldestDays
                  ? t('widgets.stat_approvals.oldest', { count: urgency.oldestDays })
                  : t('widgets.stat_approvals.oldestToday')}
              </p>
            </div>
            <MiniColumns
              height="h-10"
              max={Math.max(...WAIT_BUCKETS.map((b) => urgency.buckets[b]), 1)}
              columns={WAIT_BUCKETS.map((bucket) => {
                const count = urgency.buckets[bucket];
                return {
                  key: bucket,
                  label: t(`widgets.stat_approvals.ageShort.${bucket}`),
                  title: `${t(`widgets.stat_approvals.age.${bucket}`)}: ${count}`,
                  value: count,
                  text: formatNumber(count, language),
                  state: bucket === 'late' && count > 0 ? 'warning' : 'normal',
                };
              })}
            />
            <ChartValues
              label={t('widgets.stat_approvals.ages')}
              items={WAIT_BUCKETS.map(
                (b) => `${t(`widgets.stat_approvals.age.${b}`)}: ${urgency.buckets[b]}`,
              )}
            />
            {next.length > 0 && (
              <ul className="divide-y divide-border border-t border-border">
                {next.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-baseline justify-between gap-2 py-1.5 text-xs"
                  >
                    <span className="min-w-0 truncate font-medium">{fullName(r.employee)}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {range(r.startDate, r.endDate)} ·{' '}
                      {t('widgets.stat_approvals.days', {
                        count: r.days,
                        formatted: formatNumber(r.days, language),
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )
      }
    />
  );
}
