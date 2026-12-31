import { addDays, todayIn, weekday } from '@intime/contracts';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/cn';
import { isValidDate, pad } from '@/utils/date-text';
import { formatDay } from '@/utils/format';
import { chip, type PanelProps } from './picker-panel';

const monthStart = (year: number, month: number) => `${year}-${pad(month)}-01`;

/** The month grid of a date field: arrow keys move by days and weeks, the title opens the months. */
export function PickerCalendar({ value, onPick, onDone }: PanelProps) {
  const { t, i18n } = useTranslation('common');
  const language = i18n.language;
  const today = todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const initial = isValidDate(value) ? value : today;
  const [year, setYear] = useState(Number(initial.slice(0, 4)));
  const [month, setMonth] = useState(Number(initial.slice(5, 7)));
  const [months, setMonths] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const [focusDay, setFocusDay] = useState<string | null>(null);

  useEffect(() => {
    if (focusDay) grid.current?.querySelector<HTMLElement>(`[data-day="${focusDay}"]`)?.focus();
  }, [focusDay, year, month]);

  const shiftMonth = (delta: number) => {
    const index = year * 12 + (month - 1) + delta;
    setYear(Math.floor(index / 12));
    setMonth((index % 12) + 1);
  };

  const first = monthStart(year, month);
  // Monday first: pad with the days of the previous month so the grid starts on a Monday.
  const lead = (weekday(first) + 6) % 7;
  const gridStart = addDays(first, -lead);
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const weeks = days.slice(35).every((d) => d.slice(5, 7) !== pad(month))
    ? days.slice(0, 35)
    : days;
  const label = (date: string, options: Intl.DateTimeFormatOptions) =>
    formatDay(date, language, options);

  const onGridKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const day = (event.target as HTMLElement).dataset.day;
    if (!day) return;
    const step: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    const delta = step[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    const next = addDays(day, delta);
    setYear(Number(next.slice(0, 4)));
    setMonth(Number(next.slice(5, 7)));
    setFocusDay(next);
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-1">
        <button
          type="button"
          className={cn(chip, 'w-11 px-0')}
          aria-label={t(months ? 'previousYear' : 'previousMonth')}
          onClick={() => (months ? setYear(year - 1) : shiftMonth(-1))}
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={cn(chip, 'flex-1 capitalize')}
          aria-live="polite"
          aria-expanded={months}
          onClick={() => setMonths(!months)}
        >
          {months ? year : label(first, { month: 'long', year: 'numeric' })}
        </button>
        <button
          type="button"
          className={cn(chip, 'w-11 px-0')}
          aria-label={t(months ? 'nextYear' : 'nextMonth')}
          onClick={() => (months ? setYear(year + 1) : shiftMonth(1))}
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
      </div>

      {months ? (
        <div className="grid grid-cols-3 gap-1">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={m === month}
              onClick={() => {
                setMonth(m);
                setMonths(false);
              }}
              className={cn(
                chip,
                'capitalize',
                m === month && 'bg-primary text-primary-foreground hover:bg-primary/90',
              )}
            >
              {label(monthStart(year, m), { month: 'short' })}
            </button>
          ))}
        </div>
      ) : (
        <div ref={grid} onKeyDown={onGridKey}>
          <div
            className="grid grid-cols-7 text-center text-xs text-muted-foreground"
            aria-hidden="true"
          >
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} className="py-1">
                {label(addDays('2024-01-01', i), { weekday: 'short' })}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-0.5">
            {weeks.map((day) => {
              const inMonth = day.slice(5, 7) === pad(month);
              const selected = day === value;
              return (
                <button
                  key={day}
                  type="button"
                  data-day={day}
                  aria-label={label(day, { dateStyle: 'full' })}
                  aria-pressed={selected}
                  aria-current={day === today ? 'date' : undefined}
                  // One tab stop: the selected day, else the first of the month.
                  tabIndex={selected || (!isValidDate(value) && day === first) ? 0 : -1}
                  onClick={() => {
                    onPick(day);
                    onDone();
                  }}
                  className={cn(
                    'mx-auto flex size-11 items-center justify-center rounded-md text-sm hover:bg-surface-muted',
                    !inMonth && 'text-muted-foreground',
                    day === today && !selected && 'border border-primary',
                    selected &&
                      'bg-primary font-semibold text-primary-foreground hover:bg-primary/90',
                  )}
                >
                  {Number(day.slice(8, 10))}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
        <button
          type="button"
          className={chip}
          onClick={() => {
            onPick('');
            onDone();
          }}
        >
          {t('clear')}
        </button>
        <button
          type="button"
          className={cn(chip, 'text-primary')}
          onClick={() => {
            onPick(today);
            onDone();
          }}
        >
          {t('today')}
        </button>
      </div>
    </div>
  );
}
