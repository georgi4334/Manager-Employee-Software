import { ChevronLeft, ChevronRight, MapPin, Plus, Repeat } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';
import { formatDay, formatList } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { Skeleton, SkeletonGroup } from '@/shared/ui/skeleton';
import { initials } from '@/shared/ui/tiles';
import { groupDay, itemLength } from './day-groups';
import type { CalendarItem } from './items';
import { KIND_DOT, KIND_EVENT } from './kinds';

/** Guests drawn as initials, and named, before "+N more". */
const FACES = 4;
const NAMES = 2;

/** From which width the panel stands beside its grid: it then takes the grid's height and scrolls inside it. */
const BESIDE = {
  xl: {
    frame: 'xl:relative xl:border-l xl:border-t-0 xl:pt-0',
    section: 'xl:absolute xl:inset-y-0 xl:left-5 xl:right-0',
    list: 'xl:overflow-y-auto',
  },
  '2xl': {
    frame: '2xl:relative 2xl:border-l 2xl:border-t-0 2xl:pt-0',
    section: '2xl:absolute 2xl:inset-y-0 2xl:left-5 2xl:right-0',
    list: '2xl:overflow-y-auto',
  },
} as const;

/** The picked day beside its grid: holidays, events along the hours, who is away. Every item opens its dialog. */
export function DayPanel({
  date,
  items,
  loading,
  beside,
  onStep,
  onOpen,
  onAdd,
}: {
  date: string;
  items: readonly CalendarItem[];
  loading: boolean;
  beside: keyof typeof BESIDE;
  /** Steps to the day before or after; without it the page header already names the day. */
  onStep?: (direction: -1 | 1) => void;
  onOpen: (item: CalendarItem, date: string) => void;
  onAdd: () => void;
}) {
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  const groups = groupDay(items, date);

  return (
    <div className={cn('border-t border-border pt-4', BESIDE[beside].frame)}>
      <section
        aria-label={formatDay(date, language, { dateStyle: 'full' })}
        className={cn('flex min-h-0 flex-col gap-4', BESIDE[beside].section)}
      >
        {onStep && (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold leading-tight first-letter:uppercase">
                {formatDay(date, language, { weekday: 'long' })}
              </h2>
              <p className="text-sm">{formatDay(date, language, { dateStyle: 'long' })}</p>
            </div>
            <div className="flex shrink-0">
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('nav.previousDay')}
                onClick={() => onStep(-1)}
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('nav.nextDay')}
                onClick={() => onStep(1)}
              >
                <ChevronRight className="size-5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {loading ? (
          <SkeletonGroup label={t('loading')} className="space-y-4">
            {[0, 1].map((n) => (
              <div key={n} className="space-y-2">
                <Skeleton className="h-1.5 w-full" />
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ))}
          </SkeletonGroup>
        ) : groups.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm">{t('day.empty')}</p>
            <Button variant="secondary" aria-haspopup="dialog" onClick={onAdd}>
              <Plus className="size-4" aria-hidden="true" />
              {t('day.add')}
            </Button>
          </div>
        ) : (
          // The margin leaves room for the focus outline, which the scroll box would cut off.
          <div className={cn('-m-1 min-h-0 space-y-5 p-1', BESIDE[beside].list)}>
            {groups.map((group) => (
              <div key={group.key}>
                <h3 className="text-sm font-semibold">
                  {group.key === 'events' ? t('day.events') : t(`layers.${group.key}`)}
                </h3>
                <ul className="divide-y divide-border">
                  {group.items.map((item) => (
                    <PanelItem key={item.key} item={item} date={date} onOpen={onOpen} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

interface PanelItemProps {
  item: CalendarItem;
  date: string;
  onOpen: (item: CalendarItem, date: string) => void;
}

function PanelItem(props: PanelItemProps) {
  const { kind } = props.item;
  return (
    <li className="group relative py-3 last:pb-0">
      {kind === 'holiday' ? (
        <HolidayRow {...props} />
      ) : kind === 'leave' ? (
        <LeaveRow {...props} />
      ) : (
        <EventRow {...props} />
      )}
    </li>
  );
}

/** The name of a row. The button covers the whole row, so a click anywhere opens it. */
function OpenButton({ item, date, onOpen, children }: PanelItemProps & { children: ReactNode }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => onOpen(item, date)}
      className="min-w-0 break-words text-left font-semibold leading-snug underline-offset-4 after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-ring group-hover:underline"
    >
      {children}
    </button>
  );
}

const Bar = ({ kind }: { kind: CalendarItem['kind'] }) => (
  <span
    aria-hidden="true"
    className={cn('w-1 shrink-0 self-stretch rounded-full', KIND_DOT[kind])}
  />
);

/** One line: the day's name and whose it is. */
function HolidayRow(props: PanelItemProps) {
  const { item } = props;
  return (
    <div className="flex items-center gap-3">
      <Bar kind="holiday" />
      <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3 py-0.5">
        <OpenButton {...props}>{item.title}</OpenButton>
        {item.who && <span className="shrink-0 text-sm">{item.who}</span>}
      </span>
    </div>
  );
}

/** A person who is away: initials, name, the type and the dates. */
function LeaveRow(props: PanelItemProps) {
  const { item } = props;
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  const [first = '', ...rest] = (item.who ?? '').split(' ');
  const short = (date: string) => formatDay(date, language, { day: 'numeric', month: 'short' });
  return (
    <div className="flex items-start gap-3">
      <span
        aria-hidden="true"
        className={cn(
          'event-tint grid size-10 shrink-0 place-items-center rounded-full text-xs font-semibold',
          KIND_EVENT.leave,
        )}
      >
        {initials(first, rest.at(-1))}
      </span>
      <div className="min-w-0">
        <OpenButton {...props}>{item.who || item.title}</OpenButton>
        <p className="flex flex-wrap gap-x-3 text-sm">
          {item.who && (
            <span>
              {item.title}
              {item.pending && ` (${t('day.pending')})`}
            </span>
          )}
          {item.startDate !== item.endDate && (
            <span className="tabular-nums">
              {t('day.span', { from: short(item.startDate), to: short(item.endDate) })}
            </span>
          )}
        </p>
      </div>
    </div>
  );
}

/** An event beside its hours, like a line of a timetable. */
function EventRow(props: PanelItemProps) {
  const { item, date } = props;
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  const event = item.event;
  const first = item.startDate === date;
  const last = item.endDate === date;
  const length = itemLength(item);
  const whole = item.allDay || (!first && !last);
  const when = whole
    ? t('day.allDay')
    : first && last
      ? t('day.range', { start: item.startTime, end: item.endTime })
      : first
        ? t('day.from', { start: item.startTime })
        : t('day.until', { end: item.endTime });
  const guests = (event?.attendees ?? [])
    .filter((guest) => guest.response !== 'declined')
    .map((guest) => guest.employee);

  return (
    <div className="flex items-start gap-3">
      <div className="w-14 shrink-0 text-sm tabular-nums">
        {!whole && first && last ? (
          <>
            <span className="sr-only">{when}</span>
            <span aria-hidden="true" className="block font-semibold leading-snug">
              {item.startTime}
            </span>
            <span aria-hidden="true" className="block">
              {item.endTime}
            </span>
          </>
        ) : (
          <span className="block text-xs font-semibold leading-5">{when}</span>
        )}
      </div>
      <Bar kind={item.kind} />
      <div className="min-w-0 flex-1 space-y-1">
        <OpenButton {...props}>{item.title}</OpenButton>
        <p className="flex flex-wrap gap-x-3 text-sm">
          <span>{t(`layers.${item.kind}`)}</span>
          {event?.team && <span>{event.team.name}</span>}
          {length && (
            <span>
              {length.hours === 0
                ? t('length.minutes', { minutes: length.minutes })
                : length.minutes === 0
                  ? t('length.hours', { hours: length.hours })
                  : t('length.both', length)}
            </span>
          )}
        </p>
        {item.startDate !== item.endDate && (
          <p className="text-sm">
            {t('day.span', {
              from: formatDay(item.startDate, language),
              to: formatDay(item.endDate, language),
            })}
          </p>
        )}
        {event?.location && (
          <p className="flex items-start gap-1.5 text-sm">
            <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">{event.location}</span>
          </p>
        )}
        {event?.recurrence && (
          <p className="flex items-start gap-1.5 text-sm">
            <Repeat className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>
              {t(`repeat.summary.${event.recurrence.freq}`, { count: event.recurrence.interval })}
            </span>
          </p>
        )}
        {guests.length > 0 && (
          <div className="space-y-1 pt-1 text-sm">
            <span aria-hidden="true" className="flex gap-1">
              {guests.slice(0, FACES).map((guest) => (
                <span
                  key={guest.id}
                  className="grid size-8 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground"
                >
                  {initials(guest.firstName, guest.lastName)}
                </span>
              ))}
            </span>
            <p className="break-words leading-snug">
              {formatList(
                guests.slice(0, NAMES).map((guest) => `${guest.firstName} ${guest.lastName}`),
                language,
              )}
              {guests.length > NAMES && (
                <span className="block">{t('month.more', { count: guests.length - NAMES })}</span>
              )}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
