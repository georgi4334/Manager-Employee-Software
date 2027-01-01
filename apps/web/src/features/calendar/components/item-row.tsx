import {
  Bell,
  Building2,
  CalendarDays,
  Clock,
  Flag,
  MapPin,
  MessagesSquare,
  Repeat,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { initials } from '@/components/ui/tiles';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';
import { itemLength } from '../utils/day-groups';
import { itemRepeat, type CalendarItem, type ItemKind } from '../utils/items';
import { KIND_EVENT } from '../utils/kinds';
import { useLengthText } from '../utils/length';

/** Leave shows the person's initials instead. */
const KIND_ICON: Record<Exclude<ItemKind, 'leave'>, LucideIcon> = {
  personal: CalendarDays,
  team: Users,
  company: Building2,
  one_on_one: MessagesSquare,
  holiday: Flag,
};

interface ItemRowProps {
  item: CalendarItem;
  date: string;
  /** Opens the details (and, where allowed, edit and delete) of the item. */
  onOpen: (item: CalendarItem, date: string) => void;
}

/** One item on one day: a row of its day card, like a record of attendance. The whole row opens the dialog. */
export function ItemRow({ item, date, onOpen }: ItemRowProps) {
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  const event = item.event;
  const lengthText = useLengthText();
  const length = itemLength(item);
  const repeat = itemRepeat(item);
  const Icon = item.kind === 'leave' ? null : KIND_ICON[item.kind];
  const [firstName = '', ...names] = (item.who ?? '').split(' ');

  const first = item.startDate === date;
  const last = item.endDate === date;
  const when = item.allDay
    ? t('day.allDay')
    : first && last
      ? t('day.range', { start: item.startTime, end: item.endTime })
      : first
        ? t('day.from', { start: item.startTime })
        : last
          ? t('day.until', { end: item.endTime })
          : t('day.allDay');
  const span =
    item.startDate !== item.endDate
      ? t('day.span', {
          from: formatDay(item.startDate, language),
          to: formatDay(item.endDate, language),
        })
      : null;

  return (
    <li className="group relative flex items-start gap-3 py-3 last:pb-0">
      <span
        aria-hidden="true"
        className={cn(
          'event-tint grid size-9 shrink-0 place-items-center text-xs font-semibold',
          Icon ? 'rounded-lg' : 'rounded-full',
          KIND_EVENT[item.kind],
        )}
      >
        {Icon ? <Icon className="size-4" /> : initials(firstName, names.at(-1))}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-1 sm:flex-row sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => onOpen(item, date)}
              // The button covers the whole row, so a click anywhere opens it.
              className="min-w-0 break-words text-left font-medium underline-offset-4 after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-ring group-hover:underline"
            >
              {item.who ? `${item.who} · ` : ''}
              {item.title}
            </button>
            {item.pending && (
              <span className="inline-flex items-center gap-1 rounded-full border border-warning px-2.5 py-0.5 text-xs font-semibold text-warning">
                <Clock className="size-3.5" aria-hidden="true" />
                <span className="inline-block first-letter:uppercase">{t('day.pending')}</span>
              </span>
            )}
          </div>
          <ul
            aria-label={t('day.details')}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground"
          >
            <li>{t(`layers.${item.kind}`)}</li>
            {event?.team && <li>{event.team.name}</li>}
            {event?.location && (
              <li className="inline-flex min-w-0 items-center gap-1.5">
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{event.location}</span>
              </li>
            )}
            {repeat && (
              <li className="inline-flex items-center gap-1.5">
                <Repeat className="size-3.5 shrink-0" aria-hidden="true" />
                {t(`repeat.summary.${repeat.freq}`, { count: repeat.interval })}
              </li>
            )}
            {event?.reminderMinutes && (
              <li className="inline-flex items-center gap-1.5">
                <Bell className="size-3.5 shrink-0" aria-hidden="true" />
                {t(`reminder.shown.${event.reminderMinutes === 1440 ? 1440 : 60}`)}
              </li>
            )}
          </ul>
          {event?.description && (
            <p className="line-clamp-2 whitespace-pre-line break-words text-sm">
              {event.description}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 sm:flex-col sm:items-end">
          <p className="font-medium tabular-nums">{when}</p>
          {(span || length) && (
            <p className="text-sm text-muted-foreground">
              {span ?? (length && lengthText(length))}
            </p>
          )}
        </div>
      </div>
    </li>
  );
}
