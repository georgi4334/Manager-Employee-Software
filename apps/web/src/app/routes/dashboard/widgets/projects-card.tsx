import { Briefcase, TriangleAlert, CircleAlert, CircleCheck } from 'lucide-react';
import { useProjects } from '@/api/projects/get-projects';
import { paths } from '@/config/paths';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Rows, Pill, Muted } from '@/features/dashboard/components/ui';
import { useToday } from '@/hooks/use-today';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';
import { useLang, Card, State } from './widget-parts';

const HEALTH_ORDER = { off_track: 0, at_risk: 1, on_track: 2 } as const;

const HEALTH_EDGE = { off_track: 'bg-danger', at_risk: 'bg-warning', on_track: '' } as const;

const HEALTH_PILL = { off_track: 'danger', at_risk: 'warning', on_track: 'muted' } as const;

const PROJECTS_BY_SPAN = { 1: 4, 2: 6, 3: 10, 4: 10 } as const;

/** Active projects, the ones that are off track first and marked in colour and words (ADR 0013 health). */
export function ProjectsCard() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  const query = useProjects({ q: '', status: 'active', clientId: '', page: 1 });
  const items = [...(query.data?.items ?? [])].sort(
    (a, b) =>
      HEALTH_ORDER[a.health ?? 'on_track'] - HEALTH_ORDER[b.health ?? 'on_track'] ||
      a.name.localeCompare(b.name),
  );
  const off = items.filter((p) => p.health === 'off_track').length;
  const risk = items.filter((p) => p.health === 'at_risk').length;
  const shown = items.slice(0, PROJECTS_BY_SPAN[span]);
  const hiddenAttention = items
    .slice(shown.length)
    .filter((p) => p.health && p.health !== 'on_track');
  const total = query.data?.total ?? 0;
  return (
    <Card id="projects" icon={Briefcase} to={paths.projects.list.getHref()}>
      <State query={query}>
        {items.length ? (
          <div className="space-y-3">
            {off + risk > 0 ? (
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium">
                {off > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-danger">
                    <TriangleAlert aria-hidden="true" className="size-4" />
                    {t('widgets.projects.offTrack', { count: off })}
                  </span>
                )}
                {risk > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-warning">
                    <CircleAlert aria-hidden="true" className="size-4" />
                    {t('widgets.projects.atRisk', { count: risk })}
                  </span>
                )}
              </p>
            ) : (
              <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                <CircleCheck aria-hidden="true" className="size-4" />
                {t('widgets.projects.allOnTrack', { count: items.length })}
              </p>
            )}
            <Rows>
              {shown.map((p) => {
                const health = p.health ?? 'on_track';
                const ended = health === 'off_track' && p.endDate !== null && p.endDate < today;
                return (
                  <li
                    key={p.id}
                    className="relative flex items-center justify-between gap-3 py-2.5 pl-3"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute inset-y-2 left-0 w-[3px] rounded-full',
                        HEALTH_EDGE[health],
                      )}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{p.name}</p>
                      <p
                        className={cn(
                          'truncate text-xs',
                          ended ? 'text-danger' : 'text-muted-foreground',
                        )}
                      >
                        {ended
                          ? t('widgets.projects.ended', { date: formatDay(p.endDate!, language) })
                          : p.lead
                            ? `${p.code} · ${p.lead.firstName} ${p.lead.lastName}`
                            : p.code}
                      </p>
                    </div>
                    {p.health && (
                      <div className="shrink-0">
                        <Pill tone={HEALTH_PILL[health]}>{t(`health.${health}`)}</Pill>
                      </div>
                    )}
                  </li>
                );
              })}
            </Rows>
            {hiddenAttention.length > 0 && (
              <p className="text-xs font-medium text-danger">
                {t('widgets.projects.moreAttention', { count: hiddenAttention.length })}
              </p>
            )}
            {total > items.length && (
              <p className="text-xs text-muted-foreground">
                {t('widgets.projects.ofFirst', { count: items.length, total })}
              </p>
            )}
          </div>
        ) : (
          <Muted>{t('widgets.projects.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}
