import { GOAL_STATUSES } from '@intime/contracts';
import { Flag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paths } from '@/config/paths';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted } from '@/features/dashboard/components/ui';
import { slotOf } from '@/features/dashboard/utils/chart-data';
import { formatNumber } from '@/utils/format';
import { Split, wide } from './chart-parts';
import { useLang, useDashboardAnalytics, Card, State } from './widget-parts';

/* ---------- Growth ---------- */

export function GoalStatusCard() {
  const { t, language } = useLang();
  const { t: ta } = useTranslation('analytics');
  const span = useWidgetSpan();
  const query = useDashboardAnalytics();
  const goals = query.data?.company?.goals;
  const parts = GOAL_STATUSES.map((status, i) => ({
    key: status,
    slot: slotOf(i),
    label: ta(`goalStatus.${status}`),
    value: goals?.byStatus.find((g) => g.status === status)?.count ?? 0,
  }));
  return (
    <Card id="chart_goal_status" icon={Flag} to={paths.goals.list.getHref()}>
      <State query={query}>
        {query.data &&
          (!goals || parts.every((p) => p.value === 0) ? (
            <Muted>{t('widgets.chart_goal_status.empty')}</Muted>
          ) : (
            <div className="space-y-3">
              {goals.overdue > 0 && (
                <p className="text-sm">
                  {t('widgets.chart_goal_status.overdue', { count: goals.overdue })}
                </p>
              )}
              <Split
                parts={parts}
                valueText={(v) => formatNumber(v, language)}
                size={span === 1 ? 'thin' : 'tall'}
                columns={wide(span) ? 2 : 1}
              />
            </div>
          ))}
      </State>
    </Card>
  );
}
