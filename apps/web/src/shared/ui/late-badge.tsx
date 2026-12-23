import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';

/**
 * The one "late / overdue" mark of the app (ADR 0033): the solid danger pair (4.5:1 in light and dark) with a warning
 * icon, so it reads without colour too. The word carries the meaning; by default "Late", or a more precise text such as
 * "3 days late". Use it for every late or overdue state instead of a hand-made red pill.
 */
export function LateBadge({ children, className }: { children?: ReactNode; className?: string }) {
  const { t } = useTranslation('common');
  return (
    <span
      className={cn(
        'inline-flex w-fit max-w-full shrink-0 items-center gap-1 rounded-full bg-danger px-2 py-0.5 text-xs font-semibold text-danger-foreground',
        className,
      )}
    >
      <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{children ?? t('late')}</span>
    </span>
  );
}
