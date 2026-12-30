import { TASK_STATUSES } from '@intime/contracts';
import { KanbanSquare } from 'lucide-react';
import { paths } from '@/config/paths';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted } from '@/features/dashboard/components/ui';
import { slotOf } from '@/features/dashboard/utils/chart-data';
import { formatNumber } from '@/utils/format';
import { Figure, Split, wide } from './chart-parts';
import { useLang, useTaskTotal, Card, State } from './widget-parts';

export function TaskFlowCard() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const queries = [
    useTaskTotal('todo'),
    useTaskTotal('in_progress'),
    useTaskTotal('review'),
    useTaskTotal('done'),
  ];
  const pending = queries.some((q) => q.isPending);
  const failed = queries.some((q) => q.isError);
  const parts = TASK_STATUSES.map((status, i) => ({
    key: status,
    // The stages keep their slot whatever their size.
    slot: slotOf(i),
    label: t(`taskStatus.${status}`),
    value: queries[i]?.data?.total ?? 0,
  }));
  const open = parts.filter((p) => p.key !== 'done').reduce((sum, p) => sum + p.value, 0);
  return (
    <Card id="chart_task_flow" icon={KanbanSquare} to={paths.tasks.getHref({ view: 'board' })}>
      <State query={{ isPending: pending, isError: failed }}>
        {parts.every((p) => p.value === 0) ? (
          <Muted>{t('widgets.chart_task_flow.empty')}</Muted>
        ) : (
          <div className="space-y-3">
            {span === 1 && (
              <Figure
                value={formatNumber(open, language)}
                note={t('widgets.chart_task_flow.open', { count: open })}
              />
            )}
            <Split
              parts={parts}
              valueText={(v) => formatNumber(v, language)}
              size={span === 1 ? 'thin' : 'tall'}
              columns={wide(span) ? 2 : 1}
            />
          </div>
        )}
      </State>
    </Card>
  );
}
