import { TASK_STATUSES, type Task, type TaskStatus } from '@intime/contracts';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Select } from '@/components/ui/select';
import { cn } from '@/utils/cn';
import type { useUpdateTask } from '../api/update-task';
import { STAGE } from '../utils/stages';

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

/** How far the task is, and the list to move it for people who may. */
export function StageStatus({
  task,
  update,
  waiting = false,
  children,
}: {
  task: Task;
  update: ReturnType<typeof useUpdateTask>;
  /** Another move of it is on its way. */
  waiting?: boolean;
  /** At the end of the line with the status. */
  children?: ReactNode;
}) {
  const { t } = useTranslation('tasks');
  const { icon: StageIcon, text } = STAGE[task.status];
  return (
    // the bar and its word are one thing; the 44px of the list reach into the space around it
    <div className="-mb-2">
      <StageBar status={task.status} />
      <div className="flex items-center justify-between gap-2">
        <div className="relative z-10 -ml-2 flex min-h-11 w-fit min-w-0 max-w-full items-center">
          <StageIcon
            className={cn('pointer-events-none absolute left-2 size-4', text)}
            aria-hidden="true"
          />
          {task.canMove ? (
            <Select
              className="field-sizing-content w-auto max-w-full cursor-pointer rounded-lg border-0 bg-transparent pl-8 pr-2 font-medium hover:bg-surface-muted not-supports-[appearance:base-select]:[&>option]:bg-surface"
              aria-label={t('card.status', { key: task.key })}
              value={task.status}
              disabled={update.isPending || waiting}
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
        {children}
      </div>
    </div>
  );
}
