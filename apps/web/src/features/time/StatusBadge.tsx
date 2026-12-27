import type { TimesheetStatus } from '@intime/contracts';
import { CheckCircle2, CircleDashed, Clock, RotateCcw, Undo2, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';

const TONE: Record<TimesheetStatus | 'none', string> = {
  none: 'border-border text-muted-foreground',
  open: 'border-border text-muted-foreground',
  submitted: 'border-warning text-warning',
  approved: 'border-success text-success',
  rejected: 'border-danger text-danger',
};

const ICON: Record<TimesheetStatus | 'none', LucideIcon> = {
  none: CircleDashed,
  open: RotateCcw,
  submitted: Clock,
  approved: CheckCircle2,
  rejected: Undo2,
};

/** The state of a week in words (never by colour alone). */
export function StatusBadge({ status }: { status: TimesheetStatus | null }) {
  const { t } = useTranslation('time');
  const key = status ?? 'none';
  const Icon = ICON[key];
  return (
    <span
      className={cn(
        'inline-flex w-fit shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold',
        TONE[key],
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {t(`status.${key}`)}
    </span>
  );
}
