import { weekStartOf, timeWeekChart, formatDuration } from '@intime/contracts';
import { Timer } from 'lucide-react';
import { paths } from '@/config/paths';
import { ChartValues } from '@/features/dashboard/components/charts/chart-values';
import { HBars } from '@/features/dashboard/components/charts/h-bars';
import { type LegendItem, Legend } from '@/features/dashboard/components/charts/legend';
import { SegmentBar } from '@/features/dashboard/components/charts/segment-bar';
import { StackedColumns } from '@/features/dashboard/components/charts/stacked-columns';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted } from '@/features/dashboard/components/ui';
import { OTHER_SLOT, niceMax } from '@/features/dashboard/utils/chart-data';
import { useWeek } from '@/features/time/api/get-week';
import { useToday } from '@/hooks/use-today';
import { formatDay } from '@/utils/format';
import { wide } from './chart-parts';
import { useLang, Card, State } from './widget-parts';

/* ---------- Time & projects ---------- */

/** My hours this week: billable and not billable per day against the 8-hour line (ADR 0015 chart data). */
export function TimeChartCard() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  const query = useWeek(weekStartOf(today));
  const chart = query.data ? timeWeekChart(query.data) : null;
  const legend = (billable: number, nonBillable: number): LegendItem[] => [
    {
      key: 'billable',
      label: t('widgets.time.billable'),
      value: formatDuration(billable),
      slot: 1,
    },
    {
      key: 'not',
      label: t('widgets.time.notBillable'),
      value: formatDuration(nonBillable),
      slot: OTHER_SLOT,
    },
  ];
  return (
    <Card id="time" icon={Timer} to={paths.time.getHref()}>
      <State query={query}>
        {chart && (
          <div className="space-y-3">
            <p className="text-sm">
              {t('widgets.time.total', { duration: formatDuration(chart.total) })}{' '}
              <span className="text-muted-foreground">
                {t('widgets.time.share', { percent: chart.sharePercent })}
              </span>
            </p>
            {span === 1 ? (
              <>
                <SegmentBar
                  segments={[
                    { key: 'b', value: chart.billable, slot: 1, title: t('widgets.time.billable') },
                    {
                      key: 'n',
                      value: chart.nonBillable,
                      slot: OTHER_SLOT,
                      title: t('widgets.time.notBillable'),
                    },
                  ]}
                />
                <Legend items={legend(chart.billable, chart.nonBillable)} />
              </>
            ) : (
              <div className={wide(span) ? 'grid gap-6 md:grid-cols-[3fr_2fr]' : 'space-y-3'}>
                <div className="space-y-3">
                  <StackedColumns
                    max={chart.scale}
                    target={{ value: 480, label: t('widgets.time.target') }}
                    columns={chart.days.map((d) => ({
                      key: d.date,
                      label: formatDay(d.date, language, { weekday: 'short' }),
                      text: formatDuration(d.total),
                      segments: [
                        {
                          key: 'b',
                          value: d.billable,
                          slot: 1,
                          title: `${t('widgets.time.billable')} ${formatDuration(d.billable)}`,
                        },
                        {
                          key: 'n',
                          value: d.nonBillable,
                          slot: OTHER_SLOT,
                          title: `${t('widgets.time.notBillable')} ${formatDuration(d.nonBillable)}`,
                        },
                      ],
                    }))}
                  />
                  <Legend items={legend(chart.billable, chart.nonBillable)} columns={2} />
                </div>
                {wide(span) && (
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold">{t('widgets.time.byProject')}</h3>
                    {chart.projects.length === 0 ? (
                      <Muted>{t('widgets.time.noProjects')}</Muted>
                    ) : (
                      <HBars
                        max={niceMax(chart.projects.map((p) => p.total))}
                        items={chart.projects.slice(0, 6).map((p) => ({
                          key: p.projectId,
                          label: p.name,
                          value: p.total,
                          text: formatDuration(p.total),
                          note: p.code,
                        }))}
                      />
                    )}
                  </section>
                )}
              </div>
            )}
            <ChartValues
              label={t('widgets.time.values')}
              items={chart.days.map((d) =>
                t('widgets.time.day', {
                  day: formatDay(d.date, language, { weekday: 'long' }),
                  total: formatDuration(d.total),
                  billable: formatDuration(d.billable),
                }),
              )}
            />
          </div>
        )}
      </State>
    </Card>
  );
}
