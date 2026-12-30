import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';
import { formatDay } from '@/shared/lib/format';

/** `accent` = the one that matters (today, scheduled); `warning` / `danger` = a due date that is near or has passed. */
export type DateTileTone = 'neutral' | 'accent' | 'warning' | 'danger';

const TONE: Record<DateTileTone, { edge: string; month: string }> = {
  neutral: { edge: 'border-border', month: 'bg-secondary text-secondary-foreground' },
  accent: { edge: 'border-accent-foreground/40', month: 'bg-accent text-accent-foreground' },
  warning: { edge: 'border-warning', month: 'bg-warning text-warning-foreground' },
  danger: { edge: 'border-danger', month: 'bg-danger text-danger-foreground' },
};

/** A small calendar leaf: month, day and weekday. Decoration: the date is always written next to it as text. */
export function DateTile({
  date,
  tinted = false,
  tone = tinted ? 'accent' : 'neutral',
}: {
  date: string;
  tinted?: boolean;
  tone?: DateTileTone;
}) {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const part = (options: Intl.DateTimeFormatOptions) => formatDay(date, language, options);
  return (
    <div
      aria-hidden="true"
      className={cn(
        'w-12 shrink-0 overflow-hidden rounded-lg border bg-surface text-center',
        TONE[tone].edge,
      )}
    >
      <p
        className={cn(
          'py-0.5 text-[0.65rem] font-semibold uppercase leading-none',
          TONE[tone].month,
        )}
      >
        {part({ month: 'short' })}
      </p>
      <p className="text-lg font-semibold leading-tight">{part({ day: 'numeric' })}</p>
      <p className="pb-0.5 text-[0.65rem] leading-none text-muted-foreground">
        {part({ weekday: 'short' })}
      </p>
    </div>
  );
}
