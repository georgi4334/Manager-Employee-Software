import {
  addDays,
  seriesInstant,
  type CalendarEvent,
  type Holiday,
  type LeaveRequest,
  type OneOnOneCalendarItem,
} from '@intime/contracts';
import type { EmailLocale } from '../../infrastructure/mail/templates.js';
import type { IcsEntry, IcsWhen } from './ics.js';

// What InTime shows, as entries of another calendar (docs/adr/0054-calendar-link.md). Only what stands here leaves InTime:
// no descriptions, guests, leave types, agendas or notes.

/**
 * The only words the server writes into the file itself; everything else is a title somebody typed. They say that somebody
 * is away and not why: a word like "Urlaub" would be wrong for sick leave.
 */
const WORDS: Record<
  EmailLocale,
  { leave: string; halfDay: string; meeting: (name: string) => string }
> = {
  en: { leave: 'Leave', halfDay: 'Leave (half a day)', meeting: (name) => `1:1 with ${name}` },
  de: {
    leave: 'Abwesend',
    halfDay: 'Abwesend (halber Tag)',
    meeting: (name) => `1:1 mit ${name}`,
  },
  bg: {
    leave: 'Отсъствие',
    halfDay: 'Отсъствие (половин ден)',
    meeting: (name) => `1:1 с ${name}`,
  },
};

export interface FeedView {
  /** Time zone of the workspace: the times of events and 1:1s are in it. */
  zone: string;
  locale: EmailLocale;
  /** Where InTime runs, without a slash at the end. */
  web: string;
}

interface Times {
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
}

/** An entry has to end after it starts, also when the clocks skip its first hour. */
const MIN_LENGTH_MS = 15 * 60_000;

function whenOf(times: Times, zone: string): IcsWhen {
  if (times.startTime === null || times.endTime === null) {
    return { first: times.startDate, last: times.endDate };
  }
  const start = seriesInstant(times.startDate, times.startTime, zone);
  const end = seriesInstant(times.endDate, times.endTime, zone);
  return { start, end: end > start ? end : new Date(start.getTime() + MIN_LENGTH_MS) };
}

const dayUrl = (web: string, date: string): string => `${web}/calendar?view=day&date=${date}`;

/** An event, or one occurrence of a series. A declined invitation is not shown. */
export function eventEntries(events: readonly CalendarEvent[], view: FeedView): IcsEntry[] {
  return events
    .filter((event) => event.myResponse !== 'declined')
    .map((event) => ({
      uid: event.recurrence ? `event-${event.id}-${event.occurrenceDate}` : `event-${event.id}`,
      title: event.title,
      when: whenOf(event, view.zone),
      location: event.location,
      busy: !event.allDay,
      tentative: event.myResponse === 'needs_action' || event.myResponse === 'tentative',
      url: dayUrl(view.web, event.startDate),
    }));
}

/** Approved leave, never its type. A half day is an entry of its own, because it does not fill the day. */
export function leaveEntries(
  requests: readonly Pick<
    LeaveRequest,
    'id' | 'startDate' | 'endDate' | 'halfDayStart' | 'halfDayEnd'
  >[],
  view: FeedView,
): IcsEntry[] {
  const words = WORDS[view.locale];
  const url = `${view.web}/leave`;
  return requests.flatMap((request) => {
    const half = (part: string, date: string): IcsEntry => ({
      uid: `leave-${request.id}-${part}`,
      title: words.halfDay,
      when: { first: date, last: date },
      busy: false,
      url,
    });
    const single = request.startDate === request.endDate;
    if (single && (request.halfDayStart || request.halfDayEnd)) {
      return [half('start', request.startDate)];
    }
    const first = request.halfDayStart ? addDays(request.startDate, 1) : request.startDate;
    const last = request.halfDayEnd ? addDays(request.endDate, -1) : request.endDate;
    return [
      ...(request.halfDayStart ? [half('start', request.startDate)] : []),
      ...(first <= last
        ? [
            {
              uid: `leave-${request.id}`,
              title: words.leave,
              when: { first, last },
              busy: true,
              url,
            },
          ]
        : []),
      ...(request.halfDayEnd ? [half('end', request.endDate)] : []),
    ];
  });
}

export function meetingEntries(
  meetings: readonly OneOnOneCalendarItem[],
  view: FeedView,
): IcsEntry[] {
  return meetings.map((meeting) => ({
    uid: `meeting-${meeting.id}`,
    title: WORDS[view.locale].meeting(`${meeting.other.firstName} ${meeting.other.lastName}`),
    when: whenOf(meeting, view.zone),
    busy: true,
    url: `${view.web}/one-on-ones/${meeting.id}`,
  }));
}

/** The days off HR added; the national ones have no name of their own here and are in every other calendar. */
export function dayOffEntries(
  holidays: readonly Holiday[],
  { from, to }: { from: string; to: string },
  view: FeedView,
): IcsEntry[] {
  return holidays.flatMap((holiday) =>
    holiday.id !== null && holiday.name && holiday.date >= from && holiday.date <= to
      ? [
          {
            uid: `day-off-${holiday.id}`,
            title: holiday.name,
            when: { first: holiday.date, last: holiday.date },
            busy: false,
            url: dayUrl(view.web, holiday.date),
          },
        ]
      : [],
  );
}

const startOf = ({ when }: IcsEntry): string =>
  'first' in when ? when.first : when.start.toISOString();
const endOf = ({ when }: IcsEntry): string =>
  'first' in when ? when.last : when.end.toISOString();

/**
 * Each entry once, in order. When there are too many, what is over goes first, the oldest before the rest, and then
 * what is furthest ahead.
 */
export function nearest(entries: readonly IcsEntry[], limit: number, today: string): IcsEntry[] {
  const unique = [...new Map(entries.map((entry) => [entry.uid, entry])).values()].sort(
    (a, b) => startOf(a).localeCompare(startOf(b)) || a.uid.localeCompare(b.uid),
  );
  const past = unique.filter((entry) => endOf(entry) < today);
  const ahead = unique.filter((entry) => endOf(entry) >= today).slice(0, limit);
  const room = limit - ahead.length;
  return [...past.slice(Math.max(0, past.length - room)), ...ahead];
}
