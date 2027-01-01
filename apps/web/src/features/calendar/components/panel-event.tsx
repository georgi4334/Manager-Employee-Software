import { MapPin, Repeat } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { initials } from '@/components/ui/tiles';
import { formatDay, formatList } from '@/utils/format';
import { itemLength } from '../utils/day-groups';
import { itemRepeat } from '../utils/items';
import { useLengthText } from '../utils/length';
import { Bar, OpenButton, type PanelItemProps } from './panel-parts';

/** Guests drawn as initials, and named, before "+N more". */
const FACES = 4;
const NAMES = 2;

/** An event beside its hours, like a line of a timetable. */
export function PanelEvent(props: PanelItemProps) {
  const { item, date } = props;
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  const event = item.event;
  const first = item.startDate === date;
  const last = item.endDate === date;
  const lengthText = useLengthText();
  const length = itemLength(item);
  const repeat = itemRepeat(item);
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
          {length && <span>{lengthText(length)}</span>}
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
        {repeat && (
          <p className="flex items-start gap-1.5 text-sm">
            <Repeat className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>{t(`repeat.summary.${repeat.freq}`, { count: repeat.interval })}</span>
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
