import { formatDuration } from '@intime/contracts';
import { Activity } from 'lucide-react';
import { paths } from '@/config/paths';
import { HBars } from '@/features/dashboard/components/charts/h-bars';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted } from '@/features/dashboard/components/ui';
import { niceMax } from '@/features/dashboard/utils/chart-data';
import { Period, wide } from './chart-parts';
import { useLang, useDashboardAnalytics, Card, ANALYTICS_WEEKS, State } from './widget-parts';

export function TopProjectsCard() {
  const { t } = useLang();
  const span = useWidgetSpan();
  const query = useDashboardAnalytics();
  const projects = query.data?.time.topProjects ?? [];
  const count = span === 1 ? 3 : span === 2 ? 5 : 10;
  const shown = projects.slice(0, count);
  const total = query.data?.time.loggedMinutes ?? 0;
  return (
    <Card id="chart_top_projects" icon={Activity} to={paths.analytics.getHref()}>
      <Period>{t('lastWeeks', { count: ANALYTICS_WEEKS })}</Period>
      <State query={query}>
        {shown.length === 0 ? (
          <Muted>{t('widgets.chart_top_projects.empty')}</Muted>
        ) : (
          <HBars
            max={niceMax(shown.map((p) => p.minutes))}
            items={shown.map((p) => ({
              key: p.id,
              label: p.name,
              value: p.minutes,
              text: formatDuration(p.minutes),
              note: wide(span)
                ? t('widgets.chart_top_projects.share', {
                    code: p.code,
                    percent: total > 0 ? Math.round((p.minutes / total) * 100) : 0,
                  })
                : p.code,
            }))}
          />
        )}
      </State>
    </Card>
  );
}
