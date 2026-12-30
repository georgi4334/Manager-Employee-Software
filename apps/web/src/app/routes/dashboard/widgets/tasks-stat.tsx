import { ListChecks } from 'lucide-react';
import { useTasks } from '@/api/tasks/get-tasks';
import { paths } from '@/config/paths';
import { Stat } from './stat-parts';
import { useLang } from './widget-parts';

/* ---------- figures on top (the others are in stat-widgets.tsx) ---------- */

export function TasksStat() {
  const { t } = useLang();
  const query = useTasks({
    projectId: '',
    mine: true,
    status: 'open',
    type: 'all',
    q: '',
    page: 1,
    pageSize: 50,
  });
  const overdue = query.data?.items.filter((i) => i.overdue).length ?? 0;
  return (
    <Stat
      id="stat_tasks"
      icon={ListChecks}
      tone="primary"
      to={paths.tasks.getHref()}
      query={query}
      value={query.data?.total ?? 0}
      note={t('widgets.stat_tasks.note', { count: overdue })}
    />
  );
}
