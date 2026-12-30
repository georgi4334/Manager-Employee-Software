import type { Task } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useDeleteTask } from '../api/delete-task';
import { useTaskErrors } from '../hooks/use-task-errors';

/** Asks before a task is deleted for good. */
export function DeleteTaskDialog({
  open,
  task,
  onClose,
  onDeleted,
}: {
  open: boolean;
  /** The task in question; it stays while the dialog closes. */
  task?: Task;
  onClose: () => void;
  onDeleted: (task: Task) => void;
}) {
  const { t } = useTranslation('tasks');
  const errors = useTaskErrors();
  const remove = useDeleteTask();
  const close = () => {
    remove.reset();
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={close}
      title={t('delete.title')}
      subtitle={task?.key}
      busy={remove.isPending}
    >
      <p className="break-words text-sm">{t('delete.text', { title: task?.title ?? '' })}</p>
      {remove.isError && <Alert tone="danger">{errors.apiError(remove.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={remove.isPending} onClick={close}>
          {t('form.cancel')}
        </Button>
        <Button
          variant="danger"
          // still on screen while the dialog closes: it must not send twice
          disabled={remove.isPending || !open}
          onClick={() => {
            if (task) remove.mutate(task.id, { onSuccess: () => onDeleted(task) });
          }}
        >
          {t('delete.confirm')}
        </Button>
      </div>
    </Modal>
  );
}
