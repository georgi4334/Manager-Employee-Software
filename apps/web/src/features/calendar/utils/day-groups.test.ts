import { describe, expect, it } from 'vitest';
import { groupDay, itemLength } from './day-groups';
import type { CalendarItem } from './items';

const DAY = '2030-03-10';
const item = (key: string, o: Partial<CalendarItem> = {}): CalendarItem => ({
  key,
  kind: 'personal',
  title: key,
  startDate: DAY,
  endDate: DAY,
  allDay: false,
  startTime: '09:00',
  endTime: '10:00',
  ...o,
});
const whole = { allDay: true, startTime: null, endTime: null };
const shape = (items: CalendarItem[], date = DAY) =>
  groupDay(items, date).map((group) => [group.key, group.items.map((i) => i.key)]);

describe('groupDay', () => {
  it('separates holidays, events and leave, and keeps the events in the order of the day', () => {
    expect(
      shape([
        item('late', { startTime: '13:00', endTime: '15:00' }),
        item('early'),
        item('night', { startDate: '2030-03-09', startTime: '22:00', endTime: '06:00' }),
        item('away', { ...whole, kind: 'leave' }),
        item('offsite', whole),
        item('holiday', { ...whole, kind: 'holiday' }),
      ]),
    ).toEqual([
      ['holiday', ['holiday']],
      ['events', ['offsite', 'night', 'early', 'late']],
      ['leave', ['away']],
    ]);
  });

  it('lists a timed item on each of its days, first on a day it covers whole', () => {
    const trip = item('trip', { endDate: '2030-03-12', startTime: '22:00', endTime: '06:00' });
    const other = item('a meeting', { startDate: '2030-03-10', endDate: '2030-03-11' });
    expect(shape([trip])).toEqual([['events', ['trip']]]);
    expect(shape([other, trip], '2030-03-11')).toEqual([['events', ['trip', 'a meeting']]]);
    expect(shape([trip], '2030-03-12')).toEqual([['events', ['trip']]]);
    expect(shape([trip], '2030-03-13')).toEqual([]);
  });
});

describe('itemLength', () => {
  it.each([
    ['09:00', '09:45', 0, 45],
    ['09:00', '10:00', 1, 0],
    ['09:00', '10:15', 1, 15],
  ])('%s to %s', (startTime, endTime, hours, minutes) => {
    expect(itemLength(item('a', { startTime, endTime }))).toEqual({ hours, minutes });
  });

  it('counts past midnight, and says nothing for whole days or a day and more', () => {
    const night = { startTime: '22:00', endTime: '06:00', endDate: '2030-03-11' };
    expect(itemLength(item('a', night))).toEqual({ hours: 8, minutes: 0 });
    expect(itemLength(item('a', whole))).toBeNull();
    expect(itemLength(item('a', { ...night, endDate: '2030-03-12' }))).toBeNull();
  });
});
