import type { GoalScope, GoalStatus, GoalSummary } from '@intime/contracts';
import {
  Ban,
  Building2,
  CalendarDays,
  CheckCircle2,
  CircleDot,
  CornerLeftUp,
  ListChecks,
  PencilLine,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { LateBadge } from '@/components/ui/late-badge';
import { ProgressBar, type ProgressTone } from '@/components/ui/progress-bar';
import { initials } from '@/components/ui/tiles';
import { paths } from '@/config/paths';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';

/** The same meaning per scope as in the calendar: personal orange, team blue, company green. */
export const SCOPE_STYLE: Record<GoalScope, { icon: LucideIcon; text: string; tile: string }> = {
  personal: { icon: User, text: 'text-primary', tile: 'bg-primary text-primary-foreground' },
  team: { icon: Users, text: 'text-info', tile: 'bg-info text-info-foreground' },
  company: { icon: Building2, text: 'text-success', tile: 'bg-success text-success-foreground' },
};

/** Each status has its own icon and outline, so it is told apart without reading or colour. */
const STATUS_PILL: Record<GoalStatus, { icon: LucideIcon; className: string }> = {
  draft: { icon: PencilLine, className: 'border-dashed border-muted-foreground' },
  active: { icon: CircleDot, className: 'border-primary text-primary' },
  done: { icon: CheckCircle2, className: 'border-success bg-success text-success-foreground' },
  cancelled: { icon: Ban, className: 'border-border text-muted-foreground' },
};

/** Done is green, overdue red, a cancelled goal grey; everything else is the brand colour. */
export function toneOf(goal: Pick<GoalSummary, 'status' | 'overdue'>): ProgressTone {
  if (goal.status === 'done') return 'success';
  if (goal.status === 'cancelled') return 'muted';
  return goal.overdue ? 'danger' : 'primary';
}

export function GoalCard({ goal }: { goal: GoalSummary }) {
  const { t, i18n } = useTranslation('goals');
  const language = i18n.resolvedLanguage ?? 'en';
  const style = SCOPE_STYLE[goal.scope];
  const ScopeIcon = style.icon;
  const { icon: StatusIcon, className: pill } = STATUS_PILL[goal.status];
  const who =
    goal.scope === 'personal'
      ? `${goal.owner.firstName} ${goal.owner.lastName}`
      : goal.scope === 'team'
        ? (goal.team?.name ?? '')
        : null;
  const hasDetails = goal.dueDate !== null || goal.keyResultCount > 0 || goal.parent !== null;

  return (
    <li className="relative space-y-3 rounded-xl glass p-4 transition-transform duration-[var(--dur-fast)] ease-[var(--ease-ios)] glass-hover motion-safe:hover:-translate-y-0.5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'grid size-11 shrink-0 place-items-center rounded-xl text-sm font-semibold',
            goal.status === 'cancelled' ? 'bg-secondary text-secondary-foreground' : style.tile,
          )}
        >
          {goal.scope === 'personal' ? (
            initials(goal.owner.firstName, goal.owner.lastName)
          ) : (
            <ScopeIcon className="size-5" />
          )}
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <Link
            to={paths.goals.detail.getHref(goal.id)}
            className={cn(
              'block break-words text-base font-semibold leading-snug after:absolute after:inset-0 after:content-[""]',
              goal.status === 'cancelled' && 'text-muted-foreground line-through',
            )}
          >
            {goal.title}
          </Link>
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            <span className={cn('font-semibold', style.text)}>{t(`scope.${goal.scope}`)}</span>
            {who && <span>{who}</span>}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row-reverse sm:items-center">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
              pill,
            )}
          >
            <StatusIcon className="size-3.5 shrink-0" aria-hidden="true" />
            {t(`status.${goal.status}`)}
          </span>
          {goal.overdue && <LateBadge>{t('card.overdue')}</LateBadge>}
        </div>
      </div>

      <ProgressBar
        pct={goal.progressPct}
        tone={toneOf(goal)}
        label={t('progressOf', { title: goal.title })}
      />

      {hasDetails && (
        <p className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-border pt-3 text-sm">
          {goal.dueDate && (
            <span className="flex items-center gap-1.5">
              <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
              {t('card.due', { date: formatDay(goal.dueDate, language) })}
            </span>
          )}
          {goal.keyResultCount > 0 && (
            <span className="flex items-center gap-1.5">
              <ListChecks className="size-4 shrink-0" aria-hidden="true" />
              {t('card.keyResults', { count: goal.keyResultCount })}
            </span>
          )}
          {goal.parent && (
            <span className="flex min-w-0 items-center gap-1.5">
              <CornerLeftUp className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">
                {t('alignedTo')}: {goal.parent.title}
              </span>
            </span>
          )}
        </p>
      )}
    </li>
  );
}
