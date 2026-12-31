import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/cn';
import type { CalendarItem } from '../utils/items';
import { isWeekend, layoutSpans, spanRows } from '../utils/time-grid';
import { SpanBar } from './span-bar';

/**
 * The all-day items over the hours. Closed it is at most two rows high; the button, or a day's count, opens the
 * whole list, which scrolls on its own so the hours stay in view.
 */
export function AllDayRow({
  days,
  items,
  onSelect,
  onOpen,
}: {
  days: string[];
  items: readonly CalendarItem[];
  onSelect: (date: string) => void;
  onOpen: (item: CalendarItem, date: string) => void;
}) {
  const { t } = useTranslation('calendar');
  const [open, setOpen] = useState(false);
  const { shown, hidden, rows, folds } = spanRows(layoutSpans(items, days), days.length, open);
  const scrolls = folds && open;
  return (
    <div className="grid grid-cols-[4rem_minmax(0,1fr)] gap-1.5">
      {folds ? (
        <button
          type="button"
          aria-expanded={open}
          aria-label={t('day.allDayList')}
          onClick={() => setOpen(!open)}
          className="flex h-[3.75rem] flex-col items-end justify-between rounded-lg py-1.5 pr-1.5 text-right text-xs hover:bg-surface-muted"
        >
          {t('day.allDay')}
          <ChevronDown
            className={cn('size-4 transition-transform', open && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
      ) : (
        <span aria-hidden="true" className="flex h-7 items-center justify-end pr-1.5 text-xs">
          {t('day.allDay')}
        </span>
      )}
      <div
        {...(scrolls && { tabIndex: 0, role: 'group', 'aria-label': t('day.allDay') })}
        // Six and a half rows: the cut one says that there is more. A scrollbar here would shift the columns.
        className={cn(scrolls && 'max-h-[13rem] overflow-y-auto rounded-lg [scrollbar-width:none]')}
      >
        <div
          aria-hidden="true"
          className="grid gap-x-1.5 gap-y-1"
          style={{
            gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${rows}, 1.75rem)`,
          }}
        >
          {days.map((date, day) => (
            <div
              key={date}
              onClick={() => onSelect(date)}
              className={cn(
                'min-w-0 rounded-lg border border-border',
                !scrolls && '-my-0.5',
                isWeekend(date) ? 'bg-surface-muted' : 'bg-surface',
              )}
              style={{ gridColumn: day + 1, gridRow: '1 / -1' }}
            />
          ))}
          {shown.map((span) => (
            <SpanBar key={span.item.key} span={span} days={days} onOpen={onOpen} />
          ))}
          {days.map(
            (date, day) =>
              (hidden[day] ?? 0) > 0 && (
                <p
                  key={date}
                  onClick={() => setOpen(true)}
                  className="z-10 mx-0.5 flex min-w-0 cursor-pointer items-center rounded-md px-2 text-xs hover:bg-accent hover:text-accent-foreground"
                  style={{ gridColumn: day + 1, gridRow: rows }}
                >
                  <span className="truncate">{t('month.more', { count: hidden[day] })}</span>
                </p>
              ),
          )}
        </div>
      </div>
    </div>
  );
}
