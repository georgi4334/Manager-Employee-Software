import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';

export type ProgressTone = 'primary' | 'success' | 'danger' | 'muted';

const FILL: Record<ProgressTone, string> = {
  primary: 'bg-primary',
  success: 'bg-success',
  danger: 'bg-danger',
  muted: 'bg-muted-foreground',
};

/**
 * Progress of a goal, a key result or a checklist (ADR 0033): a slim flat bar with the percentage
 * beside it, so the fill is never the only carrier of the information. The number has a fixed width,
 * so bars under each other end at the same place.
 */
export function ProgressBar({
  pct,
  label,
  tone = 'primary',
}: {
  pct: number;
  label: string;
  tone?: ProgressTone;
}) {
  const { t } = useTranslation('common');
  const value = Math.min(100, Math.max(0, pct));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-valuetext={t('percent', { pct })}
      className="flex items-center gap-3"
    >
      <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-border">
        <span
          data-testid="progress-fill"
          data-tone={tone}
          className={cn('block h-full rounded-full', FILL[tone])}
          style={{ width: `${value}%` }}
        />
      </span>
      <span
        aria-hidden="true"
        className="w-12 shrink-0 whitespace-nowrap text-right text-sm font-semibold tabular-nums"
      >
        {t('percent', { pct })}
      </span>
    </div>
  );
}
