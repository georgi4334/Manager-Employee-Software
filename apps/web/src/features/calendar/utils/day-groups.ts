import { daysBetween } from '@intime/contracts';
import { itemsOnDay, type CalendarItem } from './items';

/** What a day panel shows under one heading. */
export interface DayGroup {
  key: 'holiday' | 'events' | 'leave';
  items: CalendarItem[];
}

/** A day's items by what they are: holidays, events (whole days, then along the hours), who is away. */
export function groupDay(items: readonly CalendarItem[], date: string): DayGroup[] {
  const listed = itemsOnDay(items, date);
  const events = listed.filter((item) => item.kind !== 'holiday' && item.kind !== 'leave');
  const whole = (item: CalendarItem) =>
    item.allDay || (item.startDate < date && item.endDate > date);
  const groups: DayGroup[] = [
    { key: 'holiday', items: listed.filter((item) => item.kind === 'holiday') },
    {
      key: 'events',
      items: [...events.filter(whole), ...events.filter((item) => !whole(item))],
    },
    { key: 'leave', items: listed.filter((item) => item.kind === 'leave') },
  ];
  return groups.filter((group) => group.items.length > 0);
}

const minuteOfDay = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** How long a timed item lasts by its local times; null for whole days and for a day or longer. */
export function itemLength(item: CalendarItem): { hours: number; minutes: number } | null {
  if (item.allDay || !item.startTime || !item.endTime) return null;
  const total =
    daysBetween(item.startDate, item.endDate) * 1440 +
    minuteOfDay(item.endTime) -
    minuteOfDay(item.startTime);
  if (total <= 0 || total >= 1440) return null;
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}
