import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';
import { formatDay } from '@/shared/lib/format';

/** A small calendar leaf: month, day and weekday. Decoration: the date is always written next to it as text. */
export function DateTile({ date, tinted = false }: { date: string; tinted?: boolean }) {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const part = (options: Intl.DateTimeFormatOptions) => formatDay(date, language, options);
  return (
    <div
      aria-hidden="true"
      className={cn(
        'w-12 shrink-0 overflow-hidden rounded-lg border bg-surface text-center',
        tinted ? 'border-accent-foreground/40' : 'border-border',
      )}
    >
      <p
        className={cn(
          'py-0.5 text-[0.65rem] font-semibold uppercase leading-none',
          tinted ? 'bg-accent text-accent-foreground' : 'bg-secondary text-secondary-foreground',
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
