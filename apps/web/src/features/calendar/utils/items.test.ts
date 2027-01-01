import type { CalendarEvent, OneOnOneCalendarItem } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { itemFromMeeting, itemRepeat, itemsOnDay, type CalendarItem } from './items';

const item = (key: string, o: Partial<CalendarItem> = {}): CalendarItem => ({
  key,
  kind: 'personal',
  title: key,
  startDate: '2026-11-03',
  endDate: '2026-11-03',
  allDay: true,
  startTime: null,
  endTime: null,
  ...o,
});

describe('items on a day', () => {
  it('includes items that span the day, with inclusive ends, and no others', () => {
    const multi = item('multi', { startDate: '2026-11-02', endDate: '2026-11-04' });
    for (const [date, expected] of [
      ['2026-11-01', false],
      ['2026-11-02', true],
      ['2026-11-03', true],
      ['2026-11-04', true],
      ['2026-11-05', false],
    ] as const) {
      expect(itemsOnDay([multi], date).length === 1, date).toBe(expected);
    }
  });

  it('puts all-day items before timed ones, which are ordered by time', () => {
    const items = [
      item('late', { allDay: false, startTime: '15:00', endTime: '16:00' }),
      item('early', { allDay: false, startTime: '08:00', endTime: '09:00' }),
      item('party', { kind: 'company' }),
      item('holiday', { kind: 'holiday' }),
      item('leave', { kind: 'leave' }),
    ];
    expect(itemsOnDay(items, '2026-11-03').map((i) => i.key)).toEqual([
      'holiday',
      'leave',
      'party',
      'early',
      'late',
    ]);
  });

  it('shows a timed multi-day event as all day on its later days', () => {
    const night = item('night', {
      allDay: false,
      startTime: '22:00',
      endTime: '06:00',
      startDate: '2026-11-03',
      endDate: '2026-11-04',
    });
    const other = item('other', {
      allDay: false,
      startTime: '09:00',
      endTime: '10:00',
      startDate: '2026-11-04',
      endDate: '2026-11-04',
    });
    expect(itemsOnDay([other, night], '2026-11-04').map((i) => i.key)).toEqual(['night', 'other']);
  });
});

describe('a 1:1', () => {
  const meeting: OneOnOneCalendarItem = {
    id: '0192f5a0-0000-7000-8000-000000000501',
    other: { id: '0192f5a0-0000-7000-8000-000000000003', firstName: 'Eve', lastName: 'Eng' },
    startDate: '2026-11-03',
    startTime: '23:45',
    endDate: '2026-11-04',
    endTime: '00:15',
    status: 'scheduled',
    repeatWeeks: 2,
  };

  it('is a timed item that keeps its meeting, also past midnight', () => {
    expect(itemFromMeeting(meeting, '1:1 with Eve Eng')).toEqual({
      key: `one_on_one:${meeting.id}`,
      kind: 'one_on_one',
      title: '1:1 with Eve Eng',
      startDate: '2026-11-03',
      endDate: '2026-11-04',
      allDay: false,
      startTime: '23:45',
      endTime: '00:15',
      meeting,
    });
  });

  it('stands among the events by its time', () => {
    const items = [
      item('late', { allDay: false, startTime: '23:50', endTime: '23:59' }),
      itemFromMeeting(meeting, '1:1'),
      item('early', { allDay: false, startTime: '08:00', endTime: '09:00' }),
    ];
    expect(itemsOnDay(items, '2026-11-03').map((i) => i.title)).toEqual(['early', '1:1', 'late']);
  });

  it('says how often it repeats, like an event, or nothing', () => {
    expect(itemRepeat(itemFromMeeting(meeting, '1:1'))).toEqual({ freq: 'weekly', interval: 2 });
    expect(itemRepeat(itemFromMeeting({ ...meeting, repeatWeeks: null }, '1:1'))).toBeNull();
    const recurrence = { freq: 'monthly', interval: 1, weekdays: null, until: null, count: null };
    expect(
      itemRepeat(item('event', { event: { recurrence } as unknown as CalendarEvent })),
    ).toEqual(recurrence);
    expect(itemRepeat(item('leave', { kind: 'leave' }))).toBeNull();
  });
});
