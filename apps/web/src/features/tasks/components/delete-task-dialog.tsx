import type { Task } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/modal';
import { DeleteTaskQuestion } from './delete-task-question';

/** Asks before a task is deleted for good, from the bin on a card. */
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
  return (
    <Modal open={open} onClose={onClose} title={t('delete.title')} subtitle={task?.key}>
      {task && (
        <DeleteTaskQuestion task={task} closing={!open} onCancel={onClose} onDeleted={onDeleted} />
      )}
    </Modal>
  );
}
