import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';
import type { CalendarItem } from '../utils/items';
import { KIND_EVENT } from '../utils/kinds';
import type { Span } from '../utils/time-grid';

/** An all-day item over the days it covers; an end that lies outside the shown days is cut straight. */
export function SpanBar({
  span,
  days,
  onOpen,
}: {
  span: Span;
  days: readonly string[];
  onOpen: (item: CalendarItem, date: string) => void;
}) {
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  const { item, from, to, lane, before, after } = span;
  const short = (date: string) => formatDay(date, language, { day: 'numeric', month: 'short' });
  // The dates need room beside the title: three columns of a week, or the one wide column of a day.
  const dated = item.startDate !== item.endDate && (to - from >= 2 || days.length === 1);
  return (
    <div
      onClick={() => onOpen(item, days[from] ?? item.startDate)}
      className={cn(
        'event-tint relative flex min-w-0 cursor-pointer items-center gap-3 overflow-hidden pl-3 pr-2 text-xs hover:brightness-95',
        before ? 'rounded-l-none' : 'ml-0.5 rounded-l-md',
        after ? 'rounded-r-none' : 'mr-0.5 rounded-r-md',
        KIND_EVENT[item.kind],
      )}
      style={{ gridColumn: `${from + 1} / ${to + 2}`, gridRow: lane + 1 }}
    >
      {!before && (
        <span className="absolute inset-y-1.5 left-1 w-0.5 rounded-full bg-[var(--event)]" />
      )}
      <p className="min-w-0 flex-1 truncate font-semibold">
        {item.who ? `${item.who} · ` : ''}
        {item.title}
        {item.pending && ` (${t('day.pending')})`}
      </p>
      {dated && (
        <p className="shrink-0 tabular-nums">
          {t('day.span', { from: short(item.startDate), to: short(item.endDate) })}
        </p>
      )}
    </div>
  );
}
