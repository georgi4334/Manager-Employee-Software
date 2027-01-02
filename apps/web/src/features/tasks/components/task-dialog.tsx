import type { Task } from '@intime/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Modal } from '@/components/ui/modal';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { paths } from '@/config/paths';
import { useMessages } from '@/hooks/use-messages';
import { isApiError } from '@/lib/api-error';
import { useTask } from '../api/get-task';
import { DeleteTaskQuestion } from './delete-task-question';
import { TaskDetails } from './task-details';
import { TaskForm } from './task-form';
import { TaskTalk } from './task-talk';

interface TaskDialogProps {
  /** The task in the address, or null while none is open. */
  id: string | null;
  /** What the list knows about it, shown until the answer is there. */
  known?: Task;
  draft: string;
  onDraft: (text: string) => void;
  /** A comment that was typed here was sent. */
  onSent: (taskId: string, text: string) => void;
  /** Which opening asks for the newest comment, or null: each one shows it once. */
  toNewest: string | null;
  onClose: () => void;
  onDeleted: (task: Task) => void;
}

/** An open task: what it is about and the talk on it. Changing and deleting it happen in the same dialog. */
export function TaskDialog({
  id,
  known,
  draft,
  onDraft,
  onSent,
  toNewest,
  onClose,
  onDeleted,
}: TaskDialogProps) {
  const { t } = useTranslation('tasks');
  const messages = useMessages();
  const [view, setView] = useState<'read' | 'edit' | 'delete'>('read');
  // The task stays while the dialog closes, and another one starts to be read.
  const [shown, setShown] = useState(id);
  const [seen, setSeen] = useState(id);
  const [newestFor, setNewestFor] = useState<string | null>(null);
  const showedNewest = useCallback(() => setNewestFor(toNewest), [toNewest]);
  if (id !== seen) {
    setSeen(id);
    setNewestFor(null);
    if (id) {
      setShown(id);
      setView('read');
    }
  }
  // Once it is deleted nobody should ask for it again.
  const query = useTask(shown ?? '', { enabled: id !== null && view !== 'delete', known });
  const task = query.data;

  // What had the focus is gone with the form or the question.
  const content = useRef<HTMLDivElement>(null);
  const lastView = useRef(view);
  useEffect(() => {
    if (lastView.current !== view && view === 'read') content.current?.focus();
    lastView.current = view;
  }, [view]);

  const title =
    view === 'edit'
      ? t('form.editTitle')
      : view === 'delete'
        ? t('delete.title')
        : (task?.title ?? t('details.title'));
  const gone = isApiError(query.error, 'NOT_FOUND') || isApiError(query.error, 'VALIDATION_FAILED');
  // While it is open, a failed look for news changes nothing; only a task that is gone closes the book.
  const failed = query.isError && (gone || !task);

  return (
    <Modal
      open={id !== null}
      onClose={onClose}
      title={title}
      subtitle={
        task &&
        (view === 'read' ? (
          <>
            {task.key}
            {' · '}
            <Link
              to={paths.projects.detail.getHref(task.project.id)}
              className="break-words font-medium text-primary underline-offset-2 hover:underline"
            >
              {task.project.name}
            </Link>
          </>
        ) : (
          task.key
        ))
      }
    >
      {query.isPending && (
        <SkeletonGroup label={t('loading')} className="space-y-3">
          <Skeleton className="h-5 w-2/5" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </SkeletonGroup>
      )}
      {failed && (
        <Alert tone={gone ? 'info' : 'danger'}>
          {gone ? t('details.gone') : messages.apiError(query.error)}
        </Alert>
      )}
      {task && !failed && view === 'read' && (
        <div ref={content} tabIndex={-1} className="space-y-4 outline-none">
          <TaskDetails
            task={task}
            onEdit={() => setView('edit')}
            onDelete={() => setView('delete')}
          />
          <TaskTalk
            key={task.id}
            task={task}
            draft={draft}
            onDraft={onDraft}
            onSent={(text) => onSent(task.id, text)}
            toNewest={toNewest !== null && toNewest !== newestFor}
            onNewest={showedNewest}
          />
        </div>
      )}
      {task && !failed && view === 'edit' && (
        <TaskForm task={task} onCancel={() => setView('read')} onSaved={() => setView('read')} />
      )}
      {task && view === 'delete' && (
        <DeleteTaskQuestion
          task={task}
          closing={id === null}
          onCancel={() => setView('read')}
          onDeleted={onDeleted}
        />
      )}
    </Modal>
  );
}
