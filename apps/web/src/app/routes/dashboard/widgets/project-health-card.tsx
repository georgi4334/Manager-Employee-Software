import { HeartPulse } from 'lucide-react';
import { useProjects } from '@/api/projects/get-projects';
import { paths } from '@/config/paths';
import { type HBar, HBars } from '@/features/dashboard/components/charts/h-bars';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted } from '@/features/dashboard/components/ui';
import { niceMax } from '@/features/dashboard/utils/chart-data';
import { formatNumber } from '@/utils/format';
import { wide } from './chart-parts';
import { useLang, Card, State } from './widget-parts';

const HEALTH_TONE: Record<'on_track' | 'at_risk' | 'off_track', HBar['tone']> = {
  on_track: 'neutral',
  at_risk: 'warning',
  off_track: 'danger',
};

export function ProjectHealthCard() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const query = useProjects({ q: '', status: 'active', clientId: '', page: 1 });
  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const rows = (['on_track', 'at_risk', 'off_track'] as const).map((health) => ({
    health,
    count: items.filter((p) => p.health === health).length,
  }));
  const atRisk = items.filter((p) => p.health === 'at_risk' || p.health === 'off_track');
  return (
    <Card id="chart_project_health" icon={HeartPulse} to={paths.projects.list.getHref()}>
      <State query={query}>
        {items.length === 0 ? (
          <Muted>{t('widgets.chart_project_health.empty')}</Muted>
        ) : (
          <div className="space-y-3">
            <HBars
              max={niceMax(rows.map((r) => r.count))}
              items={rows.map((r) => ({
                key: r.health,
                label: t(`health.${r.health}`),
                value: r.count,
                text: formatNumber(r.count, language),
                tone: HEALTH_TONE[r.health],
              }))}
            />
            {total > items.length && (
              <p className="text-xs text-muted-foreground">
                {t('widgets.chart_project_health.ofTotal', { shown: items.length, total })}
              </p>
            )}
            {wide(span) && atRisk.length > 0 && (
              <section className="space-y-1">
                <h3 className="text-sm font-semibold">
                  {t('widgets.chart_project_health.attention')}
                </h3>
                <ul className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
                  {atRisk.slice(0, 6).map((p) => (
                    <li key={p.id} className="flex justify-between gap-2">
                      <span className="truncate">{p.name}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {p.health && t(`health.${p.health}`)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </State>
    </Card>
  );
}
