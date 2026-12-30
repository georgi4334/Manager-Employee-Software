import { formatDuration } from '@intime/contracts';
import { ChartColumn } from 'lucide-react';
import { paths } from '@/config/paths';
import { Bars } from '@/features/dashboard/components/ui';
import { formatNumber, formatDay } from '@/utils/format';
import { useLang, useDashboardAnalytics, Card, State } from './widget-parts';

export function AnalyticsCard() {
  const { t, language } = useLang();
  const query = useDashboardAnalytics();
  const data = query.data;
  return (
    <Card id="analytics" icon={ChartColumn} to={paths.analytics.getHref()}>
      <State query={query}>
        {data && (
          <div className="space-y-3">
            <p className="text-sm">
              {t('widgets.analytics.summary', {
                people: formatNumber(data.people.headcount, language),
                days: formatNumber(data.absence.days, language),
              })}
            </p>
            <Bars
              items={data.time.weeks.slice(-8).map((w) => ({
                key: w.weekStart,
                label: formatDay(w.weekStart, language, { day: 'numeric', month: 'short' }),
                value: w.minutes,
                text: formatDuration(w.minutes),
              }))}
            />
          </div>
        )}
      </State>
    </Card>
  );
}
