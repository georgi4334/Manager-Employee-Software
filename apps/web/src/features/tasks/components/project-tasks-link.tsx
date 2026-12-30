import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useTasks } from '@/api/tasks/get-tasks';
import { Card, CardTitle } from '@/components/ui/card';
import { paths } from '@/config/paths';
import { usePermission } from '@/lib/authorization';

/** On the project page: the number of open tasks and a link to them. */
export function ProjectTasksLink({ projectId }: { projectId: string }) {
  const { t } = useTranslation('tasks');
  const allowed = usePermission('task.view');
  const open = useTasks(
    { projectId, mine: false, status: 'open', type: 'all', q: '', page: 1, pageSize: 1 },
    allowed,
  );
  if (!allowed) return null;
  return (
    <Card className="space-y-2">
      <CardTitle>{t('title')}</CardTitle>
      <p className="text-sm text-muted-foreground">
        {open.data ? t('link.open', { count: open.data.total }) : t('loading')}
      </p>
      <Link
        to={paths.tasks.getHref({ project: projectId })}
        className="inline-flex min-h-11 items-center text-sm text-primary underline"
      >
        {t('link.go')}
      </Link>
    </Card>
  );
}
