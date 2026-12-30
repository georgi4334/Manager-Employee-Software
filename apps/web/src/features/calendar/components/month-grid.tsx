import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';
import { monthOf } from '../utils/dates';
import { itemsOnDay, type CalendarItem } from '../utils/items';
import { KIND_DOT } from '../utils/kinds';
import { isWeekend } from '../utils/time-grid';

/** Titles a day has room for on wide screens; the rest is "+N more". */
const TITLES = 3;

interface MonthGridProps {
  /** Whole weeks, starting on Monday. */
  days: readonly string[];
  /** Names the grid: the month or the week. */
  label: string;
  /** Days outside this month (`YYYY-MM`) are quieter. */
  month?: string;
  selected: string;
  today: string;
  items: readonly CalendarItem[];
  onSelect: (date: string) => void;
  /** Opens an item's dialog (the titles in the days on wide screens). */
  onOpen: (item: CalendarItem, date: string) => void;
  /** Wider screens show titles in the days, phones only colored dots. */
  wide?: boolean;
}

/** Whole weeks, every day a tile of the same size: six of them in the month, one in the week on phones. */
export function MonthGrid({
  days,
  label,
  month,
  selected,
  today,
  items,
  onSelect,
  onOpen,
  wide = false,
}: MonthGridProps) {
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));

  return (
    <div role="grid" aria-label={label} className="space-y-1 md:space-y-1.5">
      <div
        role="row"
        className={cn('grid grid-cols-7 gap-1 text-sm md:gap-1.5', !wide && 'text-center')}
      >
        {days.slice(0, 7).map((date) => (
          <span key={date} role="columnheader" className={cn(wide && 'px-2')}>
            {formatDay(date, language, { weekday: 'short' })}
          </span>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={week[0]} role="row" className="grid grid-cols-7 gap-1 md:gap-1.5">
          {week.map((date) => {
            const list = itemsOnDay(items, date);
            const kinds = [...new Set(list.map((i) => i.kind))].slice(0, 3);
            return (
              <div
                key={date}
                role="gridcell"
                tabIndex={0}
                aria-selected={date === selected}
                aria-current={date === today ? 'date' : undefined}
                aria-label={`${formatDay(date, language, { dateStyle: 'full' })}${list.length ? `, ${t('month.count', { count: list.length })}` : ''}`}
                onClick={() => onSelect(date)}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return;
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelect(date);
                  }
                }}
                className={cn(
                  'flex min-w-0 cursor-pointer flex-col border border-border transition-[border-color] hover:border-muted-foreground',
                  wide ? 'h-32 rounded-xl p-2' : 'h-14 items-center gap-1 rounded-lg pt-1.5',
                  isWeekend(date) ? 'bg-surface-muted' : 'bg-surface',
                  month && monthOf(date) !== month && 'text-muted-foreground',
                  date === today && 'day-today',
                  date === selected &&
                    'border-transparent outline-2 -outline-offset-1 outline-dashed outline-primary hover:border-transparent',
                )}
              >
                <span
                  className={cn(
                    'leading-none tabular-nums',
                    wide ? 'pt-0.5 text-xl' : 'text-base',
                    date === today && 'font-bold',
                  )}
                >
                  {Number(date.slice(8))}
                </span>
                {wide ? (
                  <span className="mt-auto flex flex-col">
                    {list.slice(0, TITLES).map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        aria-haspopup="dialog"
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpen(item, date);
                        }}
                        className="flex min-h-5 w-full min-w-0 items-center gap-1.5 rounded-sm text-left text-xs hover:underline"
                      >
                        <span
                          aria-hidden="true"
                          className={cn('h-3 w-0.5 shrink-0 rounded-full', KIND_DOT[item.kind])}
                        />
                        <span className="truncate">
                          {item.who ? `${item.who} · ` : ''}
                          {item.title}
                        </span>
                      </button>
                    ))}
                    {list.length > TITLES && (
                      <span aria-hidden="true" className="truncate pl-2 text-xs">
                        {t('month.more', { count: list.length - TITLES })}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="flex gap-0.5" aria-hidden="true">
                    {kinds.map((kind) => (
                      <span key={kind} className={cn('size-1.5 rounded-full', KIND_DOT[kind])} />
                    ))}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
