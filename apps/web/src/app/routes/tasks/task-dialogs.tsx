import type { ProjectSummary, Task } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/modal';
import { BottomToast } from '@/components/ui/toast';
import { DeleteTaskDialog } from '@/features/tasks/components/delete-task-dialog';
import { TaskDialog } from '@/features/tasks/components/task-dialog';
import { TaskForm } from '@/features/tasks/components/task-form';
import { useOpenedTask } from './use-opened-task';
import type { useTaskDialogs } from './use-task-dialogs';

interface TaskDialogsProps {
  dialogs: ReturnType<typeof useTaskDialogs>;
  /** The projects a new task can be created in. */
  projects: ProjectSummary[];
  projectId: string;
  /** The tasks on the page: an opened one is shown at once. */
  items: readonly Task[];
}

/** The dialogs of the task page: an open task, creating and changing one, the question before deleting, and the toast. */
export function TaskDialogs({ dialogs, projects, projectId, items }: TaskDialogsProps) {
  const { t } = useTranslation('tasks');
  const opened = useOpenedTask();
  const { form, deleting, toast } = dialogs;
  const sayDeleted = (task: Task) => dialogs.say(t('deleted', { key: task.key }));
  return (
    <>
      <TaskDialog
        id={opened.id}
        known={items.find((task) => task.id === opened.id)}
        draft={dialogs.draftOf(opened.id)}
        onDraft={(text) => {
          if (opened.id) dialogs.setDraft(opened.id, text);
        }}
        onSent={dialogs.clearDraft}
        toNewest={opened.toNewest}
        onClose={opened.close}
        onDeleted={(task) => {
          opened.close();
          sayDeleted(task);
        }}
      />
      <Modal
        open={form.open}
        onClose={dialogs.closeForm}
        title={t(form.task ? 'form.editTitle' : 'form.newTitle')}
        subtitle={form.task?.key}
      >
        <TaskForm
          key={form.stamp}
          task={form.task}
          projects={projects}
          defaultProjectId={projectId}
          onCancel={dialogs.closeForm}
          onSaved={(saved) => {
            dialogs.closeForm();
            if (saved) dialogs.say(t(form.task ? 'saved' : 'created', { key: saved.key }));
          }}
        />
      </Modal>
      <DeleteTaskDialog
        open={deleting.open}
        task={deleting.task}
        onClose={dialogs.closeDelete}
        onDeleted={(task) => {
          dialogs.closeDelete();
          sayDeleted(task);
        }}
      />
      <BottomToast
        message={toast?.text ?? null}
        stamp={toast?.stamp ?? 0}
        dismissLabel={t('dismiss')}
        onDismiss={dialogs.closeToast}
      />
    </>
  );
}
