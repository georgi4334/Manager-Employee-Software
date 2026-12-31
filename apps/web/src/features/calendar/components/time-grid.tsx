import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/cn';
import { formatDate, formatDay } from '@/utils/format';
import type { CalendarItem } from '../utils/items';
import { DAY_MINUTES, HOUR_PX, isWeekend, layoutDay } from '../utils/time-grid';
import { AllDayRow } from './all-day-row';
import { EventBlock } from './event-block';

/** Keeps the first hour's label whole under the sticky header. */
const LABEL_ROOM = 12;
const HOURS = Array.from({ length: 24 }, (_, h) => h);

interface TimeGridProps {
  days: string[];
  items: readonly CalendarItem[];
  today: string;
  /** Minutes after midnight now, in the workspace time zone. */
  now: number;
  selected: string;
  onSelect: (date: string) => void;
  /** Opens an item's dialog. The grid is a picture; keyboard users open items from the day panel. */
  onOpen: (item: CalendarItem, date: string) => void;
}

/**
 * Hours down, days across, each day a column of its own. The tiles on top (more than one day) choose the
 * day of the panel; the grid is a picture of the same items (aria-hidden), the panel is the accessible one.
 */
export function TimeGrid({ days, items, today, now, selected, onSelect, onOpen }: TimeGridProps) {
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  const body = useRef<HTMLDivElement>(null);
  const showsToday = days.includes(today);
  const columns = { gridTemplateColumns: `4rem repeat(${days.length}, minmax(0, 1fr))` };
  const clock = (minutes: number) =>
    formatDate(Date.UTC(2024, 0, 1, 0, minutes), language, {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC',
    });

  // Open at the current time on today's week, else at the start of a working day.
  useLayoutEffect(() => {
    const element = body.current;
    if (!element) return;
    const focus = showsToday ? now : 8 * 60;
    element.scrollTop = Math.max(0, (focus / 60) * HOUR_PX - 2 * HOUR_PX - LABEL_ROOM);
    // Only when the shown days change, not every time the clock ticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days.join(), showsToday]);

  return (
    // One scroll container for everything, so the day header, the all-day row and the hours share one width
    // (a scrollbar beside only the hours used to shift their columns against the header).
    <div
      ref={body}
      // A single day has no buttons inside, so the box itself takes the focus to be scrolled with the keys.
      {...(days.length === 1 && { tabIndex: 0, role: 'group', 'aria-label': t('views.day') })}
      // No scroll anchoring: opening the all-day list moves the hours down instead of covering them.
      className="max-h-[42rem] overflow-y-auto [overflow-anchor:none]"
    >
      <div className="sticky top-0 z-20 space-y-1.5 bg-surface pb-1.5">
        {days.length > 1 && (
          <div className="grid gap-1.5" style={columns}>
            <span />
            {days.map((date) => {
              const isToday = date === today;
              return (
                <button
                  key={date}
                  type="button"
                  aria-pressed={date === selected}
                  aria-label={`${formatDay(date, language, { dateStyle: 'full' })}${isToday ? ` · ${t('nav.today')}` : ''}`}
                  onClick={() => onSelect(date)}
                  className={cn(
                    'flex min-w-0 flex-col gap-1 rounded-xl border border-border px-2 py-2 text-left transition-[border-color] hover:border-muted-foreground',
                    isWeekend(date) ? 'bg-surface-muted' : 'bg-surface',
                    isToday && 'day-today',
                    date === selected &&
                      'border-transparent outline-2 -outline-offset-1 outline-dashed outline-primary hover:border-transparent',
                  )}
                >
                  <span className="text-sm">{formatDay(date, language, { weekday: 'short' })}</span>
                  <span className={cn('text-xl leading-none tabular-nums', isToday && 'font-bold')}>
                    {Number(date.slice(8))}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <AllDayRow days={days} items={items} onSelect={onSelect} onOpen={onOpen} />
      </div>
      <div aria-hidden="true">
        <div className="relative grid gap-1.5" style={{ ...columns, height: 24 * HOUR_PX }}>
          <div className="relative">
            {HOURS.slice(1).map((h) => (
              <span
                key={h}
                className="absolute right-0 -translate-y-1/2 text-xs tabular-nums"
                style={{ top: h * HOUR_PX }}
              >
                {clock(h * 60)}
              </span>
            ))}
            {showsToday && (
              <span
                className="absolute right-0 z-10 -translate-y-1/2 rounded bg-surface text-xs font-semibold tabular-nums text-danger"
                style={{ top: (now / 60) * HOUR_PX }}
              >
                {clock(now)}
              </span>
            )}
          </div>
          {days.map((date) => (
            <div
              key={date}
              onClick={() => onSelect(date)}
              className={cn(
                'relative min-w-0 overflow-hidden rounded-xl border border-border',
                isWeekend(date) ? 'bg-surface-muted' : 'bg-surface',
              )}
            >
              {HOURS.slice(1).map((h) => (
                <div
                  key={h}
                  className="absolute inset-x-0 border-t border-border/70"
                  style={{ top: h * HOUR_PX }}
                />
              ))}
              {layoutDay(items, date).map((segment) => (
                <EventBlock
                  key={segment.item.key}
                  segment={segment}
                  narrow={segment.lanes > 1 && days.length > 1}
                  // Side by side in a week there is room for the start only.
                  time={
                    segment.lanes > 1 && days.length > 1
                      ? clock(segment.start)
                      : `${clock(segment.start)} – ${clock(Math.min(segment.end, DAY_MINUTES))}`
                  }
                  onOpen={() => onOpen(segment.item, date)}
                />
              ))}
              {date === today && (
                <div
                  className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-danger"
                  style={{ top: (now / 60) * HOUR_PX }}
                >
                  <span className="absolute left-0 -top-[3px] size-2 rounded-full bg-danger" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
