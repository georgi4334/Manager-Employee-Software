import type { Task } from '@intime/contracts';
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
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LateBadge } from '@/components/ui/late-badge';
import { initials } from '@/components/ui/tiles';
import { cn } from '@/utils/cn';
import { formatDay, formatNumber } from '@/utils/format';

/** Only what is not usual: a high or low priority, a non-functional task. */
export function TaskTags({ task }: { task: Task }) {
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

/** A line of the facts: the icons share the avatar's column, so all texts start at the same place. */
function Fact({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <p className="flex gap-2">
      <span aria-hidden="true" className="grid h-5 w-7 shrink-0 place-items-center">
        <Icon className="size-4" />
      </span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">{children}</span>
    </p>
  );
}

/** Who has the task, by when, how long and for which milestone: one line each. */
export function TaskFacts({ task, className }: { task: Task; className?: string }) {
  const { t, i18n } = useTranslation('tasks');
  const language = i18n.resolvedLanguage ?? 'en';
  const who = task.assignee;
  const done = task.status === 'done';
  const due = task.dueDate && formatDay(task.dueDate, language);
  return (
    <div className={cn('space-y-1.5 text-sm', className)}>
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
        <Fact icon={CircleCheck}>
          {t('card.doneOn', { date: formatDay(task.doneOn, language) })}
        </Fact>
      ) : (
        due && (
          <Fact icon={CalendarDays}>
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
          </Fact>
        )
      )}
      {task.estimateHours !== null && (
        <Fact icon={Clock}>
          {t('card.hours', { hours: formatNumber(task.estimateHours, language) })}
        </Fact>
      )}
      {task.milestone && (
        <Fact icon={Flag}>
          <span className="min-w-0 break-words">{task.milestone.title}</span>
        </Fact>
      )}
    </div>
  );
}
