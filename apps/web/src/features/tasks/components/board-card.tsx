import type { Task } from '@intime/contracts';
import type { PointerEvent } from 'react';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { paths } from '@/config/paths';
import { cn } from '@/utils/cn';
import { useUpdateTask } from '../api/update-task';
import { useTaskErrors } from '../hooks/use-task-errors';
import { CommentCount } from './comment-count';
import { StageStatus } from './stage-status';
import { TaskActions } from './task-actions';
import { TaskFacts, TaskTags } from './task-facts';
import { TaskTitle } from './task-title';

/** Drag on the board (mouse; the status select stays the way for keyboard, touch and screen readers). */
export interface CardDrag {
  dragging: boolean;
  /** A move is on its way: the status list waits, another drag is sent after it. */
  saving: boolean;
  onPress: (event: PointerEvent<HTMLElement>) => void;
}

/** A task as a card in a column of the board (docs/adr/0014-tasks.md). */
export function BoardCard({
  task,
  drag,
  onEdit,
  onDelete,
}: {
  task: Task;
  drag: CardDrag;
  /** The page owns the dialogs, as a task may leave its column or the board meanwhile. */
  onEdit: () => void;
  onDelete: () => void;
}) {
  const errors = useTaskErrors();
  const update = useUpdateTask(task.id);

  return (
    <li
      data-flip={task.id}
      data-draggable={task.canMove || undefined}
      data-dragging={drag.dragging || undefined}
      onPointerDown={task.canMove ? drag.onPress : undefined}
      className={cn(
        'relative flex flex-col gap-3 rounded-xl p-3.5',
        task.canMove && 'cursor-grab pointer-coarse:cursor-auto',
        // the empty place of the card that is being dragged
        drag.dragging
          ? 'border border-dashed border-primary bg-primary/10 [&>*]:invisible'
          : 'glass glass-hover',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <Link
          to={paths.projects.detail.getHref(task.project.id)}
          className="relative z-10 inline-flex items-center rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground hover:underline"
        >
          {task.key}
        </Link>
        {task.canEdit && <TaskActions onEdit={onEdit} onDelete={onDelete} />}
      </div>
      <TaskTitle task={task} />
      <TaskTags task={task} />
      <StageStatus task={task} update={update} waiting={drag.saving}>
        <CommentCount count={task.commentCount} />
      </StageStatus>
      <TaskFacts task={task} className="border-t border-border pt-3" />
      {update.error && <Alert tone="danger">{errors.apiError(update.error)}</Alert>}
    </li>
  );
}
