import { type BudgetLevel, addDays, MAX_REPORT_DAYS, budgetUsage } from '@intime/contracts';
import { Wallet } from 'lucide-react';
import { paths } from '@/config/paths';
import { type HBar, HBars } from '@/features/dashboard/components/charts/h-bars';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted } from '@/features/dashboard/components/ui';
import { niceMax } from '@/features/dashboard/utils/chart-data';
import { useReport } from '@/features/time/api/get-report';
import { useToday } from '@/hooks/use-today';
import { Period } from './chart-parts';
import { useLang, Card, State } from './widget-parts';

const BUDGET_TONE: Record<BudgetLevel, HBar['tone']> = {
  ok: 'neutral',
  warning: 'warning',
  over: 'danger',
};

export function BudgetsCard() {
  const { t } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  // The report lists only projects with hours in its period, so look back as far as it allows (a year): a project that
  // went quiet after running over its budget must still show. Usage is always against everything ever logged.
  const query = useReport(
    { from: addDays(today, -(MAX_REPORT_DAYS - 1)), to: today, groupBy: 'project', projectId: '' },
    true,
  );
  const rows = (query.data?.rows ?? [])
    .flatMap((row) => {
      const usage = budgetUsage(row.loggedMinutes ?? 0, row.budgetMinutes);
      return usage ? [{ row, usage }] : [];
    })
    .sort((a, b) => b.usage.percent - a.usage.percent);
  const count = span === 1 ? 2 : span === 2 ? 5 : 10;
  const levels = (['over', 'warning'] as const).map((level) => ({
    level,
    count: rows.filter((r) => r.usage.level === level).length,
  }));
  return (
    <Card id="chart_budgets" icon={Wallet} to={paths.time.getHref({ tab: 'reports' })}>
      <Period>{t('widgets.chart_budgets.period')}</Period>
      <State query={query}>
        {rows.length === 0 ? (
          <Muted>{t('widgets.chart_budgets.empty')}</Muted>
        ) : (
          <div className="space-y-3">
            {span === 1 && (
              <ul className="text-sm">
                {levels.map(({ level, count: n }) => (
                  <li key={level}>
                    {t('labelCount', {
                      label: t(`widgets.chart_budgets.level.${level}`),
                      count: n,
                    })}
                  </li>
                ))}
              </ul>
            )}
            <HBars
              max={Math.max(100, niceMax(rows.map((r) => r.usage.percent)))}
              target={100}
              items={rows.slice(0, count).map(({ row, usage }) => ({
                key: row.id ?? row.label,
                label: row.label,
                value: usage.percent,
                text: t('percent', { percent: usage.percent }),
                tone: BUDGET_TONE[usage.level],
                note: t(`widgets.chart_budgets.level.${usage.level}`),
              }))}
            />
          </div>
        )}
      </State>
    </Card>
  );
}
