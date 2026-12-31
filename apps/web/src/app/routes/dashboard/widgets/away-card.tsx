import { addDays, SYSTEM_LEAVE_TYPE_KEYS } from '@intime/contracts';
import { CalendarRange } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLeaveRequests } from '@/api/leave/get-leave-requests';
import { paths } from '@/config/paths';
import { ChartValues } from '@/features/dashboard/components/charts/chart-values';
import { Legend } from '@/features/dashboard/components/charts/legend';
import { Timeline } from '@/features/dashboard/components/charts/timeline';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted } from '@/features/dashboard/components/ui';
import { OTHER_SLOT, slotOf } from '@/features/dashboard/utils/chart-data';
import { lanesBy } from '@/features/dashboard/utils/timeline-data';
import { useTypeName } from '@/features/leave/utils/names';
import { useToday } from '@/hooks/use-today';
import { formatDay, formatNumber } from '@/utils/format';
import { wide, Period, Figure } from './chart-parts';
import { useLang, Card, State } from './widget-parts';

export function AwayCard() {
  const { t, language } = useLang();
  const { t: tl } = useTranslation('leave');
  const span = useWidgetSpan();
  const typeName = useTypeName();
  const today = useToday();
  const dayCount = wide(span) ? 14 : 7;
  const days = Array.from({ length: dayCount }, (_, i) => addDays(today, i));
  const query = useLeaveRequests({
    status: 'approved',
    from: today,
    to: addDays(today, dayCount - 1),
    page: 1,
    pageSize: 100,
  });
  const requests = query.data?.items ?? [];
  const nameOf = (r: (typeof requests)[number]) => `${r.employee.firstName} ${r.employee.lastName}`;
  const typeOf = (r: (typeof requests)[number]) =>
    r.masked || !r.leaveType ? tl('absent') : typeName(r.leaveType);
  const slotFor = (r: (typeof requests)[number]) =>
    r.masked || !r.leaveType
      ? OTHER_SLOT
      : r.leaveType.key
        ? slotOf(SYSTEM_LEAVE_TYPE_KEYS.indexOf(r.leaveType.key))
        : 7;
  const date = (d: string) => formatDay(d, language, { day: 'numeric', month: 'short' });
  const awayToday = requests.filter((r) => r.startDate <= today && r.endDate >= today);
  const lanes = lanesBy(requests, (r) => r.employee.id);
  const maxLanes = wide(span) ? 10 : 6;
  return (
    <Card id="chart_away" icon={CalendarRange} to={paths.leave.getHref({ tab: 'team' })}>
      <Period>{t('nextDays', { count: dayCount })}</Period>
      <State query={query}>
        {requests.length === 0 ? (
          <Muted>{t('widgets.chart_away.empty')}</Muted>
        ) : (
          <div className="space-y-3">
            {span === 1 ? (
              <>
                <Figure
                  value={formatNumber(awayToday.length, language)}
                  note={t('widgets.chart_away.awayToday', { count: awayToday.length })}
                />
                <ul className="space-y-1 text-sm">
                  {requests.slice(0, 3).map((r) => (
                    <li key={r.id} className="truncate">
                      {t('widgets.chart_away.until', { name: nameOf(r), date: date(r.endDate) })}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <Timeline
                  days={days}
                  todayLabel={t('widgets.chart_away.today')}
                  dayLabels={days.map((d) =>
                    formatDay(d, language, wide(span) ? { day: 'numeric' } : { weekday: 'short' }),
                  )}
                  lanes={lanes.slice(0, maxLanes).map((lane) => ({
                    key: lane.key,
                    label: nameOf(lane.items[0]!),
                    ranges: lane.items.map((r) => ({
                      key: r.id,
                      from: r.startDate,
                      to: r.endDate,
                      slot: slotFor(r),
                      title: t('widgets.chart_away.range', {
                        name: nameOf(r),
                        type: typeOf(r),
                        from: date(r.startDate),
                        to: date(r.endDate),
                      }),
                    })),
                  }))}
                />
                {lanes.length > maxLanes && (
                  <p className="text-xs text-muted-foreground">
                    {t('morePeople', { count: lanes.length - maxLanes })}
                  </p>
                )}
                <Legend
                  columns={wide(span) ? 3 : 2}
                  items={[...new Map(requests.map((r) => [slotFor(r), r])).values()].map((r) => ({
                    key: String(slotFor(r)),
                    label: typeOf(r),
                    slot: slotFor(r),
                  }))}
                />
              </>
            )}
            <ChartValues
              label={t('widgets.chart_away.values')}
              items={requests.map((r) =>
                t('widgets.chart_away.range', {
                  name: nameOf(r),
                  type: typeOf(r),
                  from: date(r.startDate),
                  to: date(r.endDate),
                }),
              )}
            />
          </div>
        )}
      </State>
    </Card>
  );
}
