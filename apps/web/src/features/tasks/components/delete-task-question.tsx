import type { Task } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useDialogBusy } from '@/components/ui/modal';
import { useDeleteTask } from '../api/delete-task';
import { useTaskErrors } from '../hooks/use-task-errors';

/** The question before a task is deleted for good, inside a dialog. */
export function DeleteTaskQuestion({
  task,
  closing = false,
  onCancel,
  onDeleted,
}: {
  task: Task;
  /** Still on screen while the dialog closes: it must not send twice. */
  closing?: boolean;
  onCancel: () => void;
  onDeleted: (task: Task) => void;
}) {
  const { t } = useTranslation('tasks');
  const errors = useTaskErrors();
  const remove = useDeleteTask();
  useDialogBusy(remove.isPending);
  return (
    <>
      <p className="break-words text-sm">{t('delete.text', { title: task.title })}</p>
      {remove.isError && <Alert tone="danger">{errors.apiError(remove.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={remove.isPending} onClick={onCancel}>
          {t('form.cancel')}
        </Button>
        <Button
          variant="danger"
          disabled={remove.isPending || closing}
          onClick={() => remove.mutate(task.id, { onSuccess: () => onDeleted(task) })}
        >
          {t('delete.confirm')}
        </Button>
      </div>
    </>
  );
}
