import { useTranslation } from 'react-i18next';
import { DateTile } from '@/components/ui/date-tile';
import { formatDay } from '@/utils/format';
import { itemsOnDay, type CalendarItem } from '../utils/items';
import { ItemRow } from './item-row';

interface DayListProps {
  days: string[];
  items: readonly CalendarItem[];
  today: string;
  onOpen: (item: CalendarItem, date: string) => void;
}

/** The agenda: a card for each day with something on it, like the day cards of attendance. */
export function DayList({ days, items, today, onOpen }: DayListProps) {
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  const shown = days
    .map((date) => ({ date, list: itemsOnDay(items, date) }))
    .filter((day) => day.list.length > 0);

  if (shown.length === 0) {
    return <p className="rounded-xl glass p-4 text-center text-sm">{t('agenda.empty')}</p>;
  }
  return (
    <div className="space-y-3">
      {shown.map(({ date, list }) => (
        <section
          key={date}
          aria-label={formatDay(date, language, { dateStyle: 'full' })}
          className="space-y-3 rounded-xl glass p-4"
        >
          <div className="flex items-center gap-3">
            <DateTile date={date} tinted={date === today} />
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">
                {formatDay(date, language, { weekday: 'long', day: 'numeric', month: 'long' })}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t('month.count', { count: list.length })}
              </p>
            </div>
            {date === today && (
              <span className="rounded-full border border-primary px-2.5 py-1 text-xs font-semibold text-primary">
                {t('nav.today')}
              </span>
            )}
          </div>
          <ul className="divide-y divide-border border-t border-border">
            {list.map((item) => (
              <ItemRow key={item.key} item={item} date={date} onOpen={onOpen} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
