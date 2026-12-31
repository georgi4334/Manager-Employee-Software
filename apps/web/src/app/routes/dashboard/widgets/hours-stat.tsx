import { weekStartOf, timeWeekChart, formatDuration } from '@intime/contracts';
import { Timer } from 'lucide-react';
import { TargetBar } from '@/components/ui/progress';
import { paths } from '@/config/paths';
import { ChartValues } from '@/features/dashboard/components/charts/chart-values';
import { HBars } from '@/features/dashboard/components/charts/h-bars';
import { MiniColumns } from '@/features/dashboard/components/charts/mini-columns';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { shares, OTHER_SLOT } from '@/features/dashboard/utils/chart-data';
import { weekPace } from '@/features/dashboard/utils/figure-data';
import { useWeek } from '@/features/time/api/get-week';
import { useToday } from '@/hooks/use-today';
import { formatDay } from '@/utils/format';
import { Stat } from './stat-parts';
import { useLang } from './widget-parts';

export function HoursStat() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  const query = useWeek(weekStartOf(today));
  const week = query.data;
  const chart = week ? timeWeekChart(week) : null;
  const total = week?.totalMinutes ?? 0;
  const billable = week?.billableMinutes ?? 0;
  const [share] = shares([billable, Math.max(0, total - billable)]);
  const pace = chart ? weekPace(total, chart.days, today) : null;
  const dayName = (date: string, form: 'narrow' | 'short' | 'long') =>
    formatDay(date, language, { weekday: form });
  return (
    <Stat
      id="stat_hours"
      icon={Timer}
      tone="primary"
      to={paths.time.getHref()}
      query={query}
      value={formatDuration(total)}
      note={t('widgets.stat_hours.share', { percent: share ?? 0 })}
      chart={
        chart &&
        pace && (
          <>
            {pace.target > 0 && (
              <div className="space-y-0.5">
                <p className="flex flex-wrap justify-between gap-x-2 text-xs">
                  <span>
                    {t('widgets.stat_hours.ofTarget', {
                      logged: formatDuration(total),
                      target: formatDuration(pace.target),
                    })}
                  </span>
                  <span
                    className={pace.onPace ? 'text-muted-foreground' : 'font-medium text-warning'}
                  >
                    {pace.onPace
                      ? t('widgets.stat_hours.onPace')
                      : t('widgets.stat_hours.behind', { expected: formatDuration(pace.expected) })}
                  </span>
                </p>
                <TargetBar value={total} target={pace.target} thin />
              </div>
            )}
            <MiniColumns
              max={chart.scale}
              reference={{ value: 480, label: t('widgets.stat_hours.dayLine') }}
              columns={chart.days.map((d) => ({
                key: d.date,
                label: dayName(d.date, span === 1 ? 'narrow' : 'short'),
                title: `${dayName(d.date, 'long')}: ${formatDuration(d.total)}`,
                value: d.total,
                state: d.date > today ? 'future' : 'normal',
                today: d.date === today,
                quiet: d.target === 0,
                segments: [
                  { key: 'b', value: d.billable, slot: 1, title: t('widgets.time.billable') },
                  {
                    key: 'n',
                    value: d.nonBillable,
                    slot: OTHER_SLOT,
                    title: t('widgets.time.notBillable'),
                  },
                ],
              }))}
            />
            <ChartValues
              label={t('widgets.stat_hours.values')}
              items={chart.days.map((d) =>
                d.date > today
                  ? t('widgets.stat_hours.notYet', { day: dayName(d.date, 'long') })
                  : `${dayName(d.date, 'long')}: ${formatDuration(d.total)}`,
              )}
            />
            {span > 2 && chart.projects.length > 0 && (
              <HBars
                max={chart.projects[0]!.total}
                items={chart.projects.slice(0, 3).map((p) => ({
                  key: p.projectId,
                  label: p.name,
                  value: p.total,
                  text: formatDuration(p.total),
                }))}
              />
            )}
          </>
        )
      }
    />
  );
}
