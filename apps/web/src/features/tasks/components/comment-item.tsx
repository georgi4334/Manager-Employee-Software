import type { TaskComment } from '@intime/contracts';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmployeeAvatar } from '@/components/ui/employee-avatar';
import { useDialogBusy } from '@/components/ui/modal';
import { useDeleteComment } from '../api/delete-comment';
import { useUpdateComment } from '../api/update-comment';
import { useCommentErrors } from '../hooks/use-comment-errors';
import { withNames, type Mentionable } from '../utils/mentions';
import { ActivityTime } from './activity-time';
import { CommentBox } from './comment-box';
import { CommentText } from './comment-text';

interface CommentItemProps {
  taskId: string;
  comment: TaskComment;
  people: readonly Mentionable[];
  /** It is being changed: time to ask who can be mentioned. */
  onEdit: () => void;
  /** See CommentBox. */
  askPeople?: () => void;
}

/** A comment: who, when and what; its author can change it, and delete it like whoever may edit the task. */
export function CommentItem({ taskId, comment, people, onEdit, askPeople }: CommentItemProps) {
  const { t } = useTranslation('tasks');
  const errorText = useCommentErrors();
  const update = useUpdateComment(taskId, comment.id);
  const remove = useDeleteComment(taskId);
  useDialogBusy(update.isPending || remove.isPending);
  const [draft, setDraft] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const { author } = comment;
  const name = author ? `${author.firstName} ${author.lastName}` : '—';

  return (
    <li className="flex gap-3">
      <EmployeeAvatar
        firstName={author?.firstName ?? '—'}
        lastName={author?.lastName ?? ''}
        className="size-8 text-xs"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start gap-1">
          <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 pt-0.5 text-sm">
            <span className="min-w-0 break-words font-semibold">{name}</span>
            <span className="text-xs text-muted-foreground">
              <ActivityTime at={comment.createdAt} />
              {comment.editedAt && ` · ${t('comments.edited')}`}
            </span>
          </p>
          {draft === null && !asking && (
            <span className="-my-2 flex shrink-0 text-muted-foreground">
              {comment.canEdit && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground"
                  aria-label={t('comments.edit')}
                  title={t('comments.edit')}
                  onClick={() => {
                    onEdit();
                    setDraft(withNames(comment.text, people));
                  }}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </Button>
              )}
              {comment.canDelete && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground"
                  aria-label={t('comments.delete', { name })}
                  title={t('comments.delete', { name })}
                  onClick={() => setAsking(true)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              )}
            </span>
          )}
        </div>
        {draft === null ? (
          <CommentText comment={comment} />
        ) : (
          <CommentBox
            autoFocus
            className="pt-1"
            label={t('comments.edit')}
            text={draft}
            onText={setDraft}
            people={people}
            askPeople={askPeople}
            sending={update.isPending}
            error={errorText(update.error)}
            submitLabel={t(update.isPending ? 'form.saving' : 'form.save')}
            onSubmit={(body) =>
              body.text === comment.text
                ? setDraft(null)
                : update.mutate(body, { onSuccess: () => setDraft(null) })
            }
          >
            <Button
              variant="secondary"
              disabled={update.isPending}
              onClick={() => {
                update.reset();
                setDraft(null);
              }}
            >
              {t('form.cancel')}
            </Button>
          </CommentBox>
        )}
        {asking && (
          <div
            role="group"
            aria-label={t('comments.deleteQuestion')}
            className="flex flex-wrap items-center justify-end gap-2 pt-1"
          >
            {/* on a phone the question has a line of its own */}
            <p className="w-full min-w-0 text-sm font-medium sm:w-auto sm:flex-1">
              {t('comments.deleteQuestion')}
            </p>
            <Button
              autoFocus
              variant="secondary"
              disabled={remove.isPending}
              onClick={() => {
                remove.reset();
                setAsking(false);
              }}
            >
              {t('form.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={remove.isPending}
              onClick={() => remove.mutate(comment.id)}
            >
              {t('comments.deleteConfirm')}
            </Button>
          </div>
        )}
        {remove.isError && <Alert tone="danger">{errorText(remove.error)}</Alert>}
      </div>
    </li>
  );
}
