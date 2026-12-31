import { weekStartOf, addDays, formatDuration } from '@intime/contracts';
import { Gauge, CircleAlert } from 'lucide-react';
import { TargetBar } from '@/components/ui/progress';
import { paths } from '@/config/paths';
import { useCapacity } from '@/features/capacity/api/get-capacity';
import { ChartValues } from '@/features/dashboard/components/charts/chart-values';
import { MiniColumns } from '@/features/dashboard/components/charts/mini-columns';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { workdayLoad } from '@/features/dashboard/utils/figure-data';
import { useToday } from '@/hooks/use-today';
import { formatDay, formatList } from '@/utils/format';
import { Stat, fullName } from './stat-parts';
import { useLang } from './widget-parts';

/** Planned share of the available time, in whole percent (0 when nothing is available). */
export const loadPercent = (planned: number, available: number) =>
  available > 0 ? Math.round((planned / available) * 100) : 0;

export function WorkloadStat() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  const from = weekStartOf(today);
  const query = useCapacity({ from, to: addDays(from, 6), projectId: '', q: '', page: 1 });
  const people = query.data?.items ?? [];
  const available = people.reduce((s, p) => s + p.availableMinutes, 0);
  const planned = people.reduce((s, p) => s + p.plannedMinutes, 0);
  const percent = loadPercent(planned, available);
  const level =
    available === 0 ? 'none' : percent > 100 ? 'over' : percent >= 85 ? 'busy' : 'balanced';
  const days = workdayLoad(people);
  const over = people.filter((p) => p.level === 'over');
  const free = people.filter((p) => p.level === 'free').length;
  const dayName = (date: string, form: 'narrow' | 'short' | 'long') =>
    formatDay(date, language, { weekday: form });
  return (
    <Stat
      id="stat_workload"
      icon={Gauge}
      tone="info"
      to={paths.capacity.getHref()}
      query={query}
      value={`${percent} %`}
      note={t(`widgets.stat_workload.level.${level}`)}
      chart={
        available > 0 && (
          <>
            <div className="space-y-0.5 text-xs">
              <p className="flex flex-wrap gap-x-3">
                {over.length > 0 && (
                  <span className="flex items-center gap-1 font-medium text-danger">
                    <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />
                    {t('widgets.stat_workload.over', { count: over.length })}
                  </span>
                )}
                {free > 0 && (
                  <span className="text-muted-foreground">
                    {t('widgets.stat_workload.free', { count: free })}
                  </span>
                )}
              </p>
              {span > 1 && over.length > 0 && (
                <p className="truncate text-muted-foreground">
                  {formatList(
                    over.map((p) => fullName(p.employee)),
                    language,
                  )}
                </p>
              )}
            </div>
            <MiniColumns
              max={Math.max(120, ...days.map((d) => d.percent))}
              reference={{ value: 100, label: '100 %' }}
              columns={days.map((d) => ({
                key: d.date,
                label: dayName(d.date, span === 1 ? 'narrow' : 'short'),
                title: `${dayName(d.date, 'long')}: ${d.percent} %`,
                value: d.percent,
                state: d.percent > 100 ? 'over' : 'normal',
                today: d.date === today,
              }))}
            />
            <ChartValues
              label={t('widgets.stat_workload.values')}
              items={days.map((d) => `${dayName(d.date, 'long')}: ${d.percent} %`)}
            />
            <div className="space-y-0.5">
              <p className="text-xs">
                {t('widgets.stat_workload.plannedOf', {
                  planned: formatDuration(planned),
                  available: formatDuration(available),
                })}
              </p>
              {span > 1 && (
                <TargetBar
                  value={planned}
                  target={available}
                  thin
                  tone={percent > 100 ? 'danger' : 'info'}
                />
              )}
            </div>
          </>
        )
      }
    />
  );
}
