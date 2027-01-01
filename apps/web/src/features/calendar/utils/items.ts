import type { CalendarEvent, OneOnOneCalendarItem, RecurrenceFreq } from '@intime/contracts';

export const ITEM_KINDS = [
  'personal',
  'team',
  'company',
  'one_on_one',
  'leave',
  'holiday',
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** Everything the calendar shows, from events and from the read-only layers: 1:1s, leave and holidays. */
export interface CalendarItem {
  key: string;
  kind: ItemKind;
  title: string;
  /** The person for leave items, the country for public holidays. */
  who?: string;
  startDate: string;
  endDate: string;
  allDay: boolean;
  startTime: string | null;
  endTime: string | null;
  /** Leave that still waits for a decision. */
  pending?: boolean;
  event?: CalendarEvent;
  /** A 1:1, which is changed on its own page (docs/adr/0052-one-on-ones-in-the-calendar.md). */
  meeting?: OneOnOneCalendarItem;
}

export const itemFromEvent = (event: CalendarEvent): CalendarItem => ({
  key: `event:${event.id}:${event.occurrenceDate}`,
  kind: event.scope,
  title: event.title,
  startDate: event.startDate,
  endDate: event.endDate,
  allDay: event.allDay,
  startTime: event.startTime,
  endTime: event.endTime,
  event,
});

/** A 1:1 of the signed-in person; `title` names the other one. */
export const itemFromMeeting = (meeting: OneOnOneCalendarItem, title: string): CalendarItem => ({
  key: `one_on_one:${meeting.id}`,
  kind: 'one_on_one',
  title,
  startDate: meeting.startDate,
  endDate: meeting.endDate,
  allDay: false,
  startTime: meeting.startTime,
  endTime: meeting.endTime,
  meeting,
});

/** How often an item repeats, or null. */
export function itemRepeat({
  event,
  meeting,
}: CalendarItem): { freq: RecurrenceFreq; interval: number } | null {
  if (event?.recurrence) return event.recurrence;
  return meeting?.repeatWeeks ? { freq: 'weekly', interval: meeting.repeatWeeks } : null;
}

export const onDay = (item: CalendarItem, date: string): boolean =>
  item.startDate <= date && date <= item.endDate;

/** All-day items first (holidays, leave, then events), then timed ones by time, then by title. */
const ORDER: Record<ItemKind, number> = {
  holiday: 0,
  leave: 1,
  company: 2,
  team: 3,
  one_on_one: 4,
  personal: 5,
};
export function itemsOnDay(items: readonly CalendarItem[], date: string): CalendarItem[] {
  return items
    .filter((item) => onDay(item, date))
    .sort((a, b) => {
      const aTimed = !a.allDay && a.startDate === date;
      const bTimed = !b.allDay && b.startDate === date;
      if (aTimed !== bTimed) return aTimed ? 1 : -1;
      if (aTimed && bTimed && a.startTime !== b.startTime) {
        return (a.startTime ?? '').localeCompare(b.startTime ?? '');
      }
      return (
        ORDER[a.kind] - ORDER[b.kind] ||
        a.title.localeCompare(b.title) ||
        a.key.localeCompare(b.key)
      );
    });
}
