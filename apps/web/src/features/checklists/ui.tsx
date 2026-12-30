import {
  checklistItemState,
  daysBetween,
  todayIn,
  type ChecklistItemState,
  type ChecklistKind,
  type ChecklistStatus,
  type ChecklistSummary,
} from '@intime/contracts';
import { Check, Clock, UserMinus, UserPlus, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCurrentUser } from '@/features/auth/use-auth';
import { cn } from '@/shared/lib/cn';
import { DateTile, type DateTileTone } from '@/shared/ui/date-tile';
import { LateBadge } from '@/shared/ui/late-badge';
import { ProgressBar } from '@/shared/ui/progress-bar';

/** "Today" in the user's time zone, for due states. */
export function useToday(): string {
  const { data: user } = useCurrentUser();
  return todayIn(user?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
}

type DueItem = { dueDate: string; done: boolean };

export const KIND_ICON: Record<ChecklistKind, LucideIcon> = {
  onboarding: UserPlus,
  offboarding: UserMinus,
};

/** When a step of a template is due, counted from the start or leaving date. */
export function useOffsetText() {
  const { t } = useTranslation('checklists');
  return (days: number) =>
    days === 0
      ? t('templates.onDay')
      : days < 0
        ? t('templates.before', { count: -days })
        : t('templates.after', { count: days });
}

const KIND_STYLE: Record<ChecklistKind, string> = {
  onboarding: 'border-success text-success',
  offboarding: 'border-info text-info',
};

export function KindPill({ kind }: { kind: ChecklistKind }) {
  const { t } = useTranslation('checklists');
  return (
    <span
      className={cn(
        'shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        KIND_STYLE[kind],
      )}
    >
      {t(`kind.${kind}`)}
    </span>
  );
}

export function StatusPill({ status }: { status: ChecklistStatus }) {
  const { t } = useTranslation('checklists');
  return (
    <span
      className={cn(
        'shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        status === 'done'
          ? 'border-success text-success'
          : status === 'cancelled'
            ? 'border-border text-muted-foreground'
            : 'border-primary text-primary',
      )}
    >
      {t(`status.${status}`)}
    </span>
  );
}

const DUE_TONE: Record<ChecklistItemState, DateTileTone> = {
  overdue: 'danger',
  due_soon: 'warning',
  open: 'neutral',
  done: 'neutral',
};

/** The due date as a calendar leaf: red once it has passed, amber when it is near. */
export function DueTile({ item, today }: { item: DueItem; today: string }) {
  return <DateTile date={item.dueDate} tone={DUE_TONE[checklistItemState(item, today)]} />;
}

const PILL =
  'inline-flex w-fit shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold';

/** How far away the due date is, in words; "Done" for a ticked step (colour is decoration). */
export function DueBadge({ item, today }: { item: DueItem; today: string }) {
  const { t } = useTranslation('checklists');
  const state = checklistItemState(item, today);
  const days = daysBetween(today, item.dueDate);
  if (state === 'done')
    return (
      <span className={cn(PILL, 'border-success text-success')}>
        <Check className="size-3.5 shrink-0" aria-hidden="true" />
        {t('status.done')}
      </span>
    );
  if (state === 'overdue') return <LateBadge>{t('dueIn.late', { count: -days })}</LateBadge>;
  return (
    <span
      className={cn(
        PILL,
        days === 0
          ? 'border-warning bg-warning text-warning-foreground'
          : state === 'due_soon'
            ? 'border-warning text-warning'
            : 'border-border text-foreground',
      )}
    >
      <Clock className="size-3.5 shrink-0" aria-hidden="true" />
      {days === 0
        ? t('dueIn.today')
        : days === 1
          ? t('dueIn.tomorrow')
          : t('dueIn.days', { count: days })}
    </span>
  );
}

/** How far a checklist is: the app's flat progress bar under the count in words. */
export function ChecklistProgress({
  checklist,
}: {
  checklist: Pick<ChecklistSummary, 'employee' | 'status' | 'done' | 'total'>;
}) {
  const { t } = useTranslation('checklists');
  const { employee, status, done, total } = checklist;
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{t('progress', { done, total })}</p>
      <ProgressBar
        pct={total === 0 ? 0 : Math.round((done / total) * 100)}
        tone={status === 'done' ? 'success' : status === 'cancelled' ? 'muted' : 'primary'}
        label={t('progressOf', { name: `${employee.firstName} ${employee.lastName}` })}
      />
    </div>
  );
}

/** A 44px round tick button with the step's name in its label. */
export function TickButton({
  title,
  done,
  disabled,
  onToggle,
  className,
}: {
  title: string;
  done: boolean;
  disabled?: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const { t } = useTranslation('checklists');
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={done ? t('untick', { title }) : t('tick', { title })}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'grid size-11 shrink-0 place-items-center rounded-full disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'grid size-6 place-items-center rounded-full border-2 transition-colors',
          done ? 'border-success bg-success text-success-foreground' : 'border-border bg-surface',
        )}
      >
        {done && <Check className="size-4" />}
      </span>
    </button>
  );
}
