import { Building2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paths } from '@/config/paths';
import { HBars } from '@/features/dashboard/components/charts/h-bars';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted } from '@/features/dashboard/components/ui';
import { niceMax } from '@/features/dashboard/utils/chart-data';
import { formatNumber } from '@/utils/format';
import { Withheld } from './chart-parts';
import { useLang, useDashboardAnalytics, Card, State } from './widget-parts';

export function DepartmentsCard() {
  const { t, language } = useLang();
  const { t: ta } = useTranslation('analytics');
  const span = useWidgetSpan();
  const query = useDashboardAnalytics();
  const people = query.data?.people;
  const rows = [...(people?.byDepartment ?? [])].sort((a, b) => b.count - a.count);
  const shown = rows.slice(0, span === 1 ? 3 : span === 2 ? 6 : rows.length);
  return (
    <Card id="chart_departments" icon={Building2} to={paths.organization.getHref()}>
      <State query={query}>
        {people &&
          (people.byDepartment === null ? (
            <Withheld />
          ) : shown.length === 0 ? (
            <Muted>{t('widgets.chart_departments.empty')}</Muted>
          ) : (
            <div className="space-y-3">
              <p className="text-sm">
                {t('widgets.chart_departments.headcount', {
                  count: people.headcount,
                  formattedCount: formatNumber(people.headcount, language),
                })}
              </p>
              <HBars
                max={niceMax(shown.map((d) => d.count))}
                items={shown.map((d) => ({
                  key: d.id ?? 'none',
                  label: d.name ?? ta('people.noDepartment'),
                  value: d.count,
                  text: formatNumber(d.count, language),
                }))}
              />
              {rows.length > shown.length && (
                <p className="text-xs text-muted-foreground">
                  {t('moreRows', { count: rows.length - shown.length })}
                </p>
              )}
            </div>
          ))}
      </State>
    </Card>
  );
}
