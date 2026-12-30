import { ChevronDown } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { initials } from '@/components/ui/tiles';
import { cn } from '@/utils/cn';
import { formatDate, formatDay } from '@/utils/format';
import type { CalendarItem } from '../utils/items';
import { KIND_EVENT } from '../utils/kinds';
import {
  DAY_MINUTES,
  isWeekend,
  layoutDay,
  layoutSpans,
  spanRows,
  type Segment,
  type Span,
} from '../utils/time-grid';

const HOUR_PX = 60;
/** Guests drawn on a block; one when it shares a week's column. */
const FACES = 3;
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

/**
 * The all-day items over the hours. Closed it is at most two rows high; the button, or a day's count, opens the
 * whole list, which scrolls on its own so the hours stay in view.
 */
function AllDayRow({
  days,
  items,
  onSelect,
  onOpen,
}: Pick<TimeGridProps, 'days' | 'items' | 'onSelect' | 'onOpen'>) {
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

/** A timed event: a tinted block with a bar at its edge, the title, the time and, with room for it, the guests. */
function EventBlock({
  segment,
  narrow,
  time,
  onOpen,
}: {
  segment: Segment;
  narrow: boolean;
  time: string;
  onOpen: () => void;
}) {
  const { item, start, end, lane, lanes } = segment;
  const height = Math.max(((end - start) / 60) * HOUR_PX - 2, 20);
  const guests = (item.event?.attendees ?? []).filter((guest) => guest.response !== 'declined');
  const faces = narrow ? 1 : FACES;
  const short = height < 40;
  const withGuests = guests.length > 0 && height >= 72;
  return (
    <div
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
      className={cn(
        'event-tint absolute flex cursor-pointer flex-col overflow-hidden rounded-md pl-3 pr-1.5 hover:brightness-95',
        short ? 'justify-center' : 'py-1.5',
        KIND_EVENT[item.kind],
      )}
      style={{
        top: (start / 60) * HOUR_PX + 1,
        height,
        left: `calc(${(lane / lanes) * 100}% + 2px)`,
        width: `calc(${100 / lanes}% - 4px)`,
      }}
    >
      <span className="absolute inset-y-0 left-0 w-1 bg-[var(--event)]" />
      <p
        className={cn(
          'shrink-0 font-semibold',
          short ? 'text-xs' : 'text-sm leading-tight',
          height >= (withGuests ? 104 : 76) ? 'line-clamp-2' : 'truncate',
        )}
      >
        {item.title}
      </p>
      {!short && <p className="shrink-0 truncate text-xs leading-4 tabular-nums">{time}</p>}
      {withGuests && (
        <span className="mt-auto flex items-center gap-1">
          {guests.slice(0, faces).map(({ employee }) => (
            <span
              key={employee.id}
              className="grid size-6 shrink-0 place-items-center rounded-full bg-surface text-[0.625rem] font-semibold ring-1 ring-[var(--event)]"
            >
              {initials(employee.firstName, employee.lastName)}
            </span>
          ))}
          {guests.length > faces && (
            <span className="text-xs font-semibold">+{guests.length - faces}</span>
          )}
        </span>
      )}
    </div>
  );
}

/** An all-day item over the days it covers; an end that lies outside the shown days is cut straight. */
function SpanBar({
  span,
  days,
  onOpen,
}: {
  span: Span;
  days: readonly string[];
  onOpen: TimeGridProps['onOpen'];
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
