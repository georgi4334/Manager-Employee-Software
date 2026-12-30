import { TASK_STATUSES, type Task, type TaskStatus } from '@intime/contracts';
import {
  CalendarDays,
  ChevronsDown,
  ChevronsUp,
  CircleCheck,
  Clock,
  Flag,
  Gauge,
  type LucideIcon,
} from 'lucide-react';
import type { PointerEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { LateBadge } from '@/components/ui/late-badge';
import { Select } from '@/components/ui/select';
import { initials } from '@/components/ui/tiles';
import { paths } from '@/config/paths';
import { cn } from '@/utils/cn';
import { formatDay, formatNumber } from '@/utils/format';
import { useUpdateTask } from '../api/update-task';
import { useTaskErrors } from '../hooks/use-task-errors';
import { STAGE } from '../utils/stages';
import { TaskActions } from './task-actions';

/** Drag on the board (mouse; the status select stays the way for keyboard, touch and screen readers). */
export interface CardDrag {
  dragging: boolean;
  /** A move is on its way: the status list waits, another drag is sent after it. */
  saving: boolean;
  onPress: (event: PointerEvent<HTMLElement>) => void;
}

/** Four steps, filled up to the current stage: a picture of how far along the task is. */
function StageBar({ status }: { status: TaskStatus }) {
  const step = TASK_STATUSES.indexOf(status);
  return (
    <span aria-hidden="true" className="flex gap-1">
      {TASK_STATUSES.map((s, i) => (
        <span
          key={s}
          className={cn(
            'h-1.5 flex-1 rounded-full',
            i <= step ? STAGE[status].bar : 'bg-secondary',
          )}
        />
      ))}
    </span>
  );
}

/** Only what is not usual: a high or low priority, a non-functional task. */
function Tags({ task }: { task: Task }) {
  const { t } = useTranslation('tasks');
  const tags: { text: string; icon: LucideIcon; className?: string }[] = [];
  if (task.priority === 'high')
    tags.push({ text: t('card.highPriority'), icon: ChevronsUp, className: 'text-primary' });
  if (task.priority === 'low') tags.push({ text: t('card.lowPriority'), icon: ChevronsDown });
  if (task.type === 'non_functional') tags.push({ text: t('type.non_functional'), icon: Gauge });
  if (tags.length === 0) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold">
      {tags.map(({ text, icon: Icon, className }) => (
        <span key={text} className={cn('flex items-center gap-2', className)}>
          <Icon className="size-4 shrink-0" aria-hidden="true" />
          {text}
        </span>
      ))}
    </p>
  );
}

/** A line of the details: the icons share the avatar's column, so all texts start at the same place. */
function Detail({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <p className="flex gap-2">
      <span aria-hidden="true" className="grid h-5 w-7 shrink-0 place-items-center">
        <Icon className="size-4" />
      </span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">{children}</span>
    </p>
  );
}

function Details({ task }: { task: Task }) {
  const { t, i18n } = useTranslation('tasks');
  const language = i18n.resolvedLanguage ?? 'en';
  const who = task.assignee;
  const done = task.status === 'done';
  const due = task.dueDate && formatDay(task.dueDate, language);
  return (
    <div className="space-y-1.5 border-t border-border pt-3 text-sm">
      <p className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={cn(
            'grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold',
            who ? 'bg-accent text-accent-foreground' : 'bg-secondary text-secondary-foreground',
          )}
        >
          {who ? initials(who.firstName, who.lastName) : '?'}
        </span>
        <span className="min-w-0 break-words">
          {who ? `${who.firstName} ${who.lastName}` : t('unassigned')}
        </span>
      </p>
      {done && task.doneOn ? (
        <Detail icon={CircleCheck}>
          {t('card.doneOn', { date: formatDay(task.doneOn, language) })}
        </Detail>
      ) : (
        due && (
          <Detail icon={CalendarDays}>
            {task.overdue && !done ? (
              <>
                {/* the label says that it was due; read aloud, the date still does too */}
                <span className="sr-only">{t('card.due', { date: due })}</span>
                <span aria-hidden="true">{due}</span>
                <LateBadge>{t('card.overdue')}</LateBadge>
              </>
            ) : (
              t('card.due', { date: due })
            )}
          </Detail>
        )
      )}
      {task.estimateHours !== null && (
        <Detail icon={Clock}>
          {t('card.hours', { hours: formatNumber(task.estimateHours, language) })}
        </Detail>
      )}
      {task.milestone && (
        <Detail icon={Flag}>
          <span className="min-w-0 break-words">{task.milestone.title}</span>
        </Detail>
      )}
    </div>
  );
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
  const { t } = useTranslation('tasks');
  const errors = useTaskErrors();
  const update = useUpdateTask(task.id);
  const stage = STAGE[task.status];
  const StageIcon = stage.icon;

  return (
    <li
      data-flip={task.id}
      data-draggable={task.canMove || undefined}
      data-dragging={drag.dragging || undefined}
      onPointerDown={task.canMove ? drag.onPress : undefined}
      className={cn(
        'flex flex-col gap-3 rounded-xl p-3.5',
        task.canMove && 'cursor-grab pointer-coarse:cursor-auto',
        // the empty place of the card that is being dragged
        drag.dragging
          ? 'border border-dashed border-primary bg-primary/10 [&>*]:invisible'
          : 'glass',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <Link
          to={paths.projects.detail.getHref(task.project.id)}
          className="inline-flex items-center rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground hover:underline"
        >
          {task.key}
        </Link>
        {task.canEdit && <TaskActions onEdit={onEdit} onDelete={onDelete} />}
      </div>
      <p className="break-words text-base font-semibold leading-snug">{task.title}</p>
      <Tags task={task} />
      {/* the bar and its word are one thing; the 44px of the list reach into the space around it */}
      <div className="-mb-2">
        <StageBar status={task.status} />
        <div className="relative -ml-2 flex min-h-11 w-fit max-w-full items-center">
          <StageIcon
            className={cn('pointer-events-none absolute left-2 size-4', stage.text)}
            aria-hidden="true"
          />
          {task.canMove ? (
            <Select
              className="field-sizing-content w-auto max-w-full cursor-pointer rounded-lg border-0 bg-transparent pl-8 pr-2 font-medium hover:bg-surface-muted not-supports-[appearance:base-select]:[&>option]:bg-surface"
              aria-label={t('card.status', { key: task.key })}
              value={task.status}
              disabled={update.isPending || drag.saving}
              onChange={(e) => update.mutate({ status: e.target.value as TaskStatus })}
            >
              {TASK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`status.${s}`)}
                </option>
              ))}
            </Select>
          ) : (
            <span className="pl-8 pr-2 text-base font-medium md:text-sm">
              {t(`status.${task.status}`)}
            </span>
          )}
        </div>
      </div>
      <Details task={task} />
      {update.error && <Alert tone="danger">{errors.apiError(update.error)}</Alert>}
    </li>
  );
}
