import type { Task, TaskActivity } from '@intime/contracts';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useDialogBusy } from '@/components/ui/modal';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { useMessages } from '@/hooks/use-messages';
import { cn } from '@/utils/cn';
import { useCreateComment, useSendingComment } from '../api/create-comment';
import { useActivity } from '../api/get-activity';
import { useTaskPeople } from '../api/get-task-people';
import { useCommentErrors } from '../hooks/use-comment-errors';
import { mentionables } from '../utils/mentions';
import { STAGE } from '../utils/stages';
import { ActivityTime } from './activity-time';
import { CommentBox } from './comment-box';
import { CommentItem } from './comment-item';

function MoveItem({ move }: { move: Extract<TaskActivity, { kind: 'status' }> }) {
  const { t } = useTranslation('tasks');
  const { icon: Icon, text } = STAGE[move.toStatus];
  const status = t(`status.${move.toStatus}`);
  return (
    <li className="flex items-baseline gap-3 text-sm text-muted-foreground">
      <span aria-hidden="true" className={cn('grid w-8 shrink-0 place-items-center', text)}>
        <Icon className="size-4 translate-y-0.5" />
      </span>
      <p className="min-w-0 break-words">
        {move.author
          ? t('comments.moved', {
              name: `${move.author.firstName} ${move.author.lastName}`,
              status,
            })
          : t('comments.movedBySomebody', { status })}
        {' · '}
        <ActivityTime at={move.createdAt} className="text-xs" />
      </p>
    </li>
  );
}

interface TaskTalkProps {
  task: Task;
  /** What was typed and not sent; the page keeps it while the dialog is closed. */
  draft: string;
  onDraft: (text: string) => void;
  /** This text was sent, perhaps after the dialog was closed. */
  onSent: (text: string) => void;
  /** Opened from a notification about a comment: show the newest one as soon as it is there. */
  toNewest: boolean;
  /** It was shown; from now on the person scrolls. */
  onNewest: () => void;
}

/** The comments on a task with its moves in between, oldest first, and the box to write (docs/adr/0053-comments-on-tasks.md). */
export function TaskTalk({ task, draft, onDraft, onSent, toNewest, onNewest }: TaskTalkProps) {
  const { t } = useTranslation('tasks');
  const messages = useMessages();
  const errorText = useCommentErrors();
  const query = useActivity(task.id);
  const [writing, setWriting] = useState(draft !== '');
  const peopleQuery = useTaskPeople(task.id, writing);
  const people = peopleQuery.data?.items;
  const offered = people ?? [];
  const askPeople = people ? undefined : () => void peopleQuery.refetch({ cancelRefetch: false });
  const send = useCreateComment(task.id, () => onSent(draft));
  const sending = useSendingComment(task.id) || send.isPending;
  useDialogBusy(sending);
  const end = useRef<HTMLDivElement>(null);

  const entries = (query.data?.pages.flatMap((page) => page.items) ?? []).reverse();
  const loaded = query.data !== undefined;
  // A failed look for news changes nothing that is there.
  const failed = query.isError && (!loaded || query.isFetchNextPageError);
  useEffect(() => {
    if (!toNewest || !loaded) return;
    end.current?.scrollIntoView?.({ block: 'end' });
    onNewest();
  }, [toNewest, loaded, onNewest]);

  return (
    <section aria-labelledby="task-comments" className="space-y-4 border-t border-border pt-4">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h3 id="task-comments" className="font-semibold">
          {task.commentCount > 0
            ? t('comments.titleCount', { count: task.commentCount })
            : t('comments.title')}
        </h3>
        {query.hasNextPage && (
          <Button
            variant="secondary"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {t('comments.earlier')}
          </Button>
        )}
      </div>
      {query.isPending && (
        <SkeletonGroup label={t('loading')} className="flex gap-3">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        </SkeletonGroup>
      )}
      {failed && (
        <div className="space-y-2">
          <Alert tone="danger">{messages.apiError(query.error)}</Alert>
          <Button variant="secondary" onClick={() => void query.refetch()}>
            {t('retry')}
          </Button>
        </div>
      )}
      {loaded && entries.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('comments.empty')}</p>
      )}
      {entries.length > 0 && (
        <ul className="space-y-4" aria-labelledby="task-comments">
          {entries.map((entry) =>
            entry.kind === 'status' ? (
              <MoveItem key={entry.id} move={entry} />
            ) : (
              <CommentItem
                key={entry.id}
                taskId={task.id}
                comment={entry}
                // its own people first: their names in the box stay the same when the others arrive
                people={mentionables(entry.mentions, offered)}
                onEdit={() => setWriting(true)}
                askPeople={askPeople}
              />
            ),
          )}
        </ul>
      )}
      {query.data?.pages[0]?.canComment === false && (
        <p className="text-sm text-muted-foreground">{t('comments.readOnly')}</p>
      )}
      {query.data?.pages[0]?.canComment && (
        <CommentBox
          className="pt-2"
          label={t('comments.write')}
          text={draft}
          onText={onDraft}
          people={mentionables(offered)}
          alone={people?.length === 0}
          onFocus={() => setWriting(true)}
          askPeople={askPeople}
          sending={sending}
          error={errorText(send.error)}
          submitLabel={t(sending ? 'comments.sending' : 'comments.send')}
          onSubmit={(body) => send.mutate(body)}
        >
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">{t('comments.readers')}</p>
        </CommentBox>
      )}
      <div ref={end} />
    </section>
  );
}
