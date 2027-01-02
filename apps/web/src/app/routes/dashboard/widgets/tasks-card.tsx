import { ListChecks } from 'lucide-react';
import { useTasks } from '@/api/tasks/get-tasks';
import { LateBadge } from '@/components/ui/late-badge';
import { paths } from '@/config/paths';
import { Legend } from '@/features/dashboard/components/charts/legend';
import { SegmentBar } from '@/features/dashboard/components/charts/segment-bar';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Pill, Rows, Row, Muted } from '@/features/dashboard/components/ui';
import { slotOf, shares } from '@/features/dashboard/utils/chart-data';
import { dueChip, byDueDate } from '@/features/dashboard/utils/figure-data';
import { useToday } from '@/hooks/use-today';
import { formatDay, formatNumber } from '@/utils/format';
import { useLang, useTaskTotal, Card, State } from './widget-parts';

/** The same list as the "My open tasks" figure, so both share one request. */
const MY_OPEN_TASKS = {
  projectId: '',
  mine: true,
  status: 'open',
  type: 'all',
  q: '',
  page: 1,
  pageSize: 50,
} as const;

const OPEN_STATUSES = ['todo', 'in_progress', 'review'] as const;

const TASKS_BY_SPAN = { 1: 3, 2: 5, 3: 8, 4: 8 } as const;

function DueChip({ dueDate, today }: { dueDate: string | null; today: string }) {
  const { t, language } = useLang();
  const chip = dueChip(dueDate, today);
  switch (chip.kind) {
    case 'none':
      return null;
    case 'overdue':
      return <LateBadge>{t('widgets.tasks.dueOverdue', { count: chip.days })}</LateBadge>;
    case 'today':
      return <Pill tone="warning">{t('widgets.tasks.dueToday')}</Pill>;
    case 'tomorrow':
      return <Pill>{t('widgets.tasks.dueTomorrow')}</Pill>;
    case 'date':
      return (
        <Pill>
          {formatDay(chip.date, language, { weekday: 'short', day: 'numeric', month: 'short' })}
        </Pill>
      );
  }
}

/** My open tasks: how they split by status, how many are overdue, and what is due next. */
export function TasksCard() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  const query = useTasks(MY_OPEN_TASKS);
  const totals = [
    useTaskTotal('todo', true),
    useTaskTotal('in_progress', true),
    useTaskTotal('review', true),
  ];
  const parts = OPEN_STATUSES.map((status, i) => ({
    key: status,
    slot: slotOf(i),
    label: t(`taskStatus.${status}`),
    value: totals[i]?.data?.total ?? 0,
  }));
  const open = query.data?.total ?? 0;
  const overdue = query.data?.items.filter((task) => task.overdue).length ?? 0;
  const next = [...(query.data?.items ?? [])].sort(byDueDate).slice(0, TASKS_BY_SPAN[span]);
  const percents = shares(parts.map((p) => p.value));
  return (
    <Card id="tasks" icon={ListChecks} to={paths.tasks.getHref()}>
      <State query={query}>
        {next.length ? (
          <div className="space-y-3">
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-semibold">{t('widgets.tasks.open', { count: open })}</span>
              {overdue > 0 && (
                <LateBadge className="self-center">
                  {t('widgets.tasks.overdue', { count: overdue })}
                </LateBadge>
              )}
            </p>
            {totals.every((q) => q.data) && (
              <div className="space-y-2">
                <SegmentBar
                  size={span === 1 ? 'thin' : 'tall'}
                  segments={parts.map((p, i) => ({
                    key: p.key,
                    value: p.value,
                    slot: p.slot,
                    title: t('partTitle', {
                      label: p.label,
                      value: formatNumber(p.value, language),
                      percent: percents[i],
                    }),
                  }))}
                />
                <Legend
                  columns={span === 1 ? 1 : 3}
                  items={parts.map((p) => ({
                    key: p.key,
                    label: p.label,
                    value: formatNumber(p.value, language),
                    slot: p.slot,
                  }))}
                />
              </div>
            )}
            <section className="space-y-1">
              <h3 className="text-xs font-semibold text-muted-foreground">
                {t('widgets.tasks.nextDue')}
              </h3>
              <Rows>
                {next.map((task) => (
                  <Row
                    key={task.id}
                    title={task.title}
                    to={paths.tasks.getHref({ task: task.id })}
                    detail={`${task.key} · ${task.project.name}`}
                    aside={<DueChip dueDate={task.dueDate} today={today} />}
                  />
                ))}
              </Rows>
            </section>
          </div>
        ) : (
          <Muted>{t('widgets.tasks.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}
