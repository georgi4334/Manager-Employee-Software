import { formatDuration } from '@intime/contracts';
import { ChartNoAxesCombined } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paths } from '@/config/paths';
import { ChartValues } from '@/features/dashboard/components/charts/chart-values';
import { TrendLine } from '@/features/dashboard/components/charts/trend-line';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted, Sparkline } from '@/features/dashboard/components/ui';
import { average, niceMax } from '@/features/dashboard/utils/chart-data';
import { formatDay } from '@/utils/format';
import { Period, Figure, wide } from './chart-parts';
import { useLang, useDashboardAnalytics, Card, ANALYTICS_WEEKS, State } from './widget-parts';

export function HoursTrendCard() {
  const { t, language } = useLang();
  const { t: ta } = useTranslation('analytics');
  const span = useWidgetSpan();
  const query = useDashboardAnalytics();
  const weeks = query.data?.time.weeks ?? [];
  const shown = span === 2 ? weeks.slice(-8) : weeks;
  const avg = average(shown.map((w) => w.minutes));
  const last = weeks[weeks.length - 1];
  const weekLabel = (date: string) => formatDay(date, language, { day: 'numeric', month: 'short' });
  return (
    <Card id="chart_hours_trend" icon={ChartNoAxesCombined} to={paths.analytics.getHref()}>
      <Period>{t('lastWeeks', { count: span === 2 ? 8 : ANALYTICS_WEEKS })}</Period>
      <State query={query}>
        {query.data &&
          (weeks.every((w) => w.minutes === 0) ? (
            <Muted>{t('widgets.chart_hours_trend.empty')}</Muted>
          ) : (
            <div className="space-y-3">
              {span === 1 ? (
                <>
                  <Figure
                    value={formatDuration(last?.minutes ?? 0)}
                    note={t('widgets.chart_hours_trend.lastWeek')}
                  />
                  <Sparkline values={weeks.map((w) => w.minutes)} className="h-10 text-chart-2" />
                  <p className="text-sm text-muted-foreground">
                    {t('widgets.chart_hours_trend.average', {
                      value: formatDuration(Math.round(avg)),
                    })}
                  </p>
                </>
              ) : (
                <TrendLine
                  height={wide(span) ? 'h-40' : 'h-28'}
                  max={niceMax(shown.map((w) => w.minutes))}
                  average={{
                    value: avg,
                    label: t('widgets.chart_hours_trend.average', {
                      value: formatDuration(Math.round(avg)),
                    }),
                  }}
                  endText={formatDuration(last?.minutes ?? 0)}
                  points={shown.map((w) => ({
                    key: w.weekStart,
                    label: weekLabel(w.weekStart),
                    value: w.minutes,
                    title:
                      ta('time.weekOf', { date: weekLabel(w.weekStart) }) +
                      ': ' +
                      formatDuration(w.minutes),
                  }))}
                />
              )}
              {wide(span) && query.data.time.billablePercent !== null && (
                <dl className="grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <dt className="text-muted-foreground">{ta('time.logged')}</dt>
                    <dd className="font-semibold">
                      {formatDuration(query.data.time.loggedMinutes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{ta('time.billable')}</dt>
                    <dd className="font-semibold">
                      {t('percent', { percent: query.data.time.billablePercent })}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{ta('time.approved')}</dt>
                    <dd className="font-semibold">
                      {t('percent', { percent: query.data.time.approvedPercent ?? 0 })}
                    </dd>
                  </div>
                </dl>
              )}
              <ChartValues
                label={ta('time.perWeek')}
                items={weeks.map((w) =>
                  t('widgets.chart_hours_trend.week', {
                    date: weekLabel(w.weekStart),
                    value: formatDuration(w.minutes),
                  }),
                )}
              />
            </div>
          ))}
      </State>
    </Card>
  );
}
