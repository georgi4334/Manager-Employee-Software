import { TASK_STATUSES, type Task, type TaskStatus } from '@intime/contracts';
import { CalendarDays, CircleCheck, Clock, Flag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Select } from '@/components/ui/select';
import { Chip, initials } from '@/components/ui/tiles';
import { paths } from '@/config/paths';
import { cn } from '@/utils/cn';
import { formatDay, formatNumber } from '@/utils/format';
import { useUpdateTask } from '../api/update-task';
import { useTaskErrors } from '../hooks/use-task-errors';
import { STAGE } from '../utils/stages';
import { CommentCount } from './comment-count';
import { TaskActions } from './task-actions';
import { TaskTitle } from './task-title';

function Assignee({ task }: { task: Task }) {
  const { t } = useTranslation('tasks');
  const who = task.assignee;
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm">
      <span
        aria-hidden="true"
        className={cn(
          'grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold',
          who ? 'bg-accent text-accent-foreground' : 'bg-secondary text-muted-foreground',
        )}
      >
        {who ? initials(who.firstName, who.lastName) : '?'}
      </span>
      <span className={cn('truncate', !who && 'text-muted-foreground')}>
        {who ? `${who.firstName} ${who.lastName}` : t('unassigned')}
      </span>
    </span>
  );
}

function Dates({ task }: { task: Task }) {
  const { t, i18n } = useTranslation('tasks');
  const language = i18n.resolvedLanguage ?? 'en';
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      {task.dueDate && (
        <span className={cn('flex items-center gap-1.5', task.overdue && 'text-danger')}>
          <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
          {t('card.due', { date: formatDay(task.dueDate, language) })}
        </span>
      )}
      {task.doneOn && (
        <span className="flex items-center gap-1.5">
          <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
          {t('card.doneOn', { date: formatDay(task.doneOn, language) })}
        </span>
      )}
      {task.estimateHours !== null && (
        <span className="flex items-center gap-1.5">
          <Clock className="size-4 shrink-0" aria-hidden="true" />
          {t('card.hours', { hours: formatNumber(task.estimateHours, language) })}
        </span>
      )}
    </span>
  );
}

/** A task as a row of the list. */
export function TaskCard({
  task,
  onEdit,
  onDelete,
}: {
  task: Task;
  /** The page owns the dialogs, as a task may leave the list meanwhile. */
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation('tasks');
  const errors = useTaskErrors();
  const update = useUpdateTask(task.id);
  const stage = STAGE[task.status];
  const StageIcon = stage.icon;

  const keyLink = (
    <Link
      to={paths.projects.detail.getHref(task.project.id)}
      className="relative z-10 inline-flex items-center rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground hover:underline"
    >
      {task.key}
    </Link>
  );
  const labels = (
    <>
      <Chip>{t(`type.${task.type}`)}</Chip>
      <Chip>{t(`priority.${task.priority}`)}</Chip>
      {task.overdue && (
        <span className="rounded-full border border-danger px-2 py-0.5 text-xs font-medium text-danger">
          {t('card.overdue')}
        </span>
      )}
    </>
  );

  const milestone = task.milestone && (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <Flag className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{task.milestone.title}</span>
    </p>
  );

  const status = task.canMove ? (
    <Select
      className="w-auto"
      aria-label={t('card.status', { key: task.key })}
      value={task.status}
      disabled={update.isPending}
      onChange={(e) => update.mutate({ status: e.target.value as TaskStatus })}
    >
      {TASK_STATUSES.map((s) => (
        <option key={s} value={s}>
          {t(`status.${s}`)}
        </option>
      ))}
    </Select>
  ) : (
    <span className={cn('flex items-center gap-1.5 text-sm font-medium', stage.text)}>
      <StageIcon className="size-4" aria-hidden="true" />
      <span className="text-foreground">{t(`status.${task.status}`)}</span>
    </span>
  );

  return (
    <li className="relative space-y-3 rounded-xl glass glass-hover p-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-4">
        <span
          aria-hidden="true"
          className={cn(
            'grid size-11 shrink-0 place-items-center rounded-xl bg-secondary',
            stage.text,
          )}
        >
          <StageIcon className="size-5" />
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <TaskTitle task={task} />
          <div className="flex flex-wrap items-center gap-1.5">
            {keyLink}
            {labels}
            <CommentCount count={task.commentCount} />
          </div>
          {milestone}
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 md:w-52">
          <Assignee task={task} />
          <Dates task={task} />
        </div>
        <div className="relative z-10 flex w-fit flex-wrap items-center gap-2 md:justify-end">
          {status}
          {task.canEdit && <TaskActions onEdit={onEdit} onDelete={onDelete} />}
        </div>
      </div>
      {update.error && <Alert tone="danger">{errors.apiError(update.error)}</Alert>}
    </li>
  );
}
