import type { Task } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { LinkedText } from '@/components/ui/linked-text';
import { useUpdateTask } from '../api/update-task';
import { useTaskErrors } from '../hooks/use-task-errors';
import { StageStatus } from './stage-status';
import { TaskFacts, TaskTags } from './task-facts';

/** A task to read: how far it is, who has it, by when and what it is about. */
export function TaskDetails({
  task,
  onEdit,
  onDelete,
}: {
  task: Task;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation('tasks');
  const errors = useTaskErrors();
  const update = useUpdateTask(task.id);
  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <div className="space-y-3">
          <StageStatus task={task} update={update} />
          <TaskTags task={task} />
        </div>
        <TaskFacts task={task} />
      </div>
      {update.error && <Alert tone="danger">{errors.apiError(update.error)}</Alert>}
      {task.description ? (
        <p className="whitespace-pre-wrap break-words text-sm">
          <LinkedText text={task.description} />
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">{t('details.noDescription')}</p>
      )}
      {task.canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onEdit}>
            {t('card.edit')}
          </Button>
          <Button variant="ghost" onClick={onDelete}>
            {t('card.delete')}
          </Button>
        </div>
      )}
    </div>
  );
}
