import { weekStartOf, addDays } from '@intime/contracts';
import { Grid3x3 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paths } from '@/config/paths';
import { useCapacity } from '@/features/capacity/api/get-capacity';
import { ChartValues } from '@/features/dashboard/components/charts/chart-values';
import { HEAT_BG } from '@/features/dashboard/components/charts/colors';
import { Heatmap } from '@/features/dashboard/components/charts/heatmap';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted } from '@/features/dashboard/components/ui';
import { type HeatLevel, heatLevel } from '@/features/dashboard/utils/chart-data';
import { useToday } from '@/hooks/use-today';
import { formatDay, formatNumber } from '@/utils/format';
import { wide } from './chart-parts';
import { useLang, Card, State } from './widget-parts';

/* ---------- Workload & delivery ---------- */

const HEAT_ORDER: HeatLevel[] = ['free', 'busy', 'full', 'over', 'leave', 'off'];

export function WorkloadHeatmapCard() {
  const { t, language } = useLang();
  const { t: tc } = useTranslation('capacity');
  const span = useWidgetSpan();
  const today = useToday();
  const from = weekStartOf(today);
  const query = useCapacity({ from, to: addDays(from, 6), projectId: '', q: '', page: 1 });
  const people = query.data?.items ?? [];
  const dayCount = wide(span) ? 7 : 5;
  const maxPeople = span === 2 ? 6 : 12;
  const levelText = (level: HeatLevel) =>
    level === 'leave' ? tc('day.leave') : level === 'off' ? tc('day.off') : tc(`level.${level}`);
  const cells = people.flatMap((p) => p.days.slice(0, dayCount).map((d) => heatLevel(d.status)));
  const counts = HEAT_ORDER.slice(0, 4).map((level) => ({
    level,
    count: cells.filter((c) => c === level).length,
  }));
  const dayName = (date: string) => formatDay(date, language, { weekday: 'short' });
  return (
    <Card id="chart_workload_heatmap" icon={Grid3x3} to={paths.capacity.getHref()}>
      <State query={query}>
        {people.length === 0 ? (
          <Muted>{t('widgets.chart_workload_heatmap.empty')}</Muted>
        ) : (
          <div className="space-y-3">
            {span === 1 ? (
              <ul className="space-y-1 text-sm">
                {counts.map(({ level, count }) => (
                  <li key={level} className="flex justify-between gap-2">
                    <span>{levelText(level)}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {t('widgets.chart_workload_heatmap.days', {
                        count,
                        formattedCount: formatNumber(count, language),
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <Heatmap
                  columns={(people[0]?.days ?? []).slice(0, dayCount).map((d) => ({
                    key: d.date,
                    label: dayName(d.date),
                  }))}
                  rows={people.slice(0, maxPeople).map((p) => ({
                    key: p.employee.id,
                    label: `${p.employee.firstName} ${p.employee.lastName}`,
                    cells: p.days.slice(0, dayCount).map((d) => ({
                      key: d.date,
                      level: heatLevel(d.status),
                      title: t('widgets.chart_workload_heatmap.cell', {
                        name: `${p.employee.firstName} ${p.employee.lastName}`,
                        day: dayName(d.date),
                        status: levelText(heatLevel(d.status)),
                      }),
                    })),
                  }))}
                />
                {people.length > maxPeople && (
                  <p className="text-xs text-muted-foreground">
                    {t('morePeople', { count: people.length - maxPeople })}
                  </p>
                )}
                <HeatLegend levelText={levelText} />
              </>
            )}
            <ChartValues
              label={t('widgets.chart_workload_heatmap.values')}
              items={people.flatMap((p) =>
                p.days.slice(0, dayCount).map((d) =>
                  t('widgets.chart_workload_heatmap.cell', {
                    name: `${p.employee.firstName} ${p.employee.lastName}`,
                    day: dayName(d.date),
                    status: levelText(heatLevel(d.status)),
                  }),
                ),
              )}
            />
          </div>
        )}
      </State>
    </Card>
  );
}

function HeatLegend({ levelText }: { levelText: (level: HeatLevel) => string }) {
  return (
    <ul aria-hidden="true" className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {HEAT_ORDER.map((level) => (
        <li key={level} className="flex items-center gap-1.5">
          <span className={`inline-block size-3 rounded-[3px] ${HEAT_BG[level]}`} />
          {levelText(level)}
        </li>
      ))}
    </ul>
  );
}
