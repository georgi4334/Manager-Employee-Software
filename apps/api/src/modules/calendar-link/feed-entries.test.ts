import type { CalendarEvent, Holiday, OneOnOneCalendarItem } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import {
  dayOffEntries,
  eventEntries,
  leaveEntries,
  meetingEntries,
  nearest,
  type FeedView,
} from './feed-entries.js';
import type { IcsEntry } from './ics.js';

const ID = '0192f5a0-0000-7000-8000-000000000001';
const view: FeedView = { zone: 'Europe/Sofia', locale: 'en', web: 'https://app.acme.eu' };

const event = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: ID,
  scope: 'personal',
  team: null,
  owner: { id: ID, firstName: 'Mia', lastName: 'Manager' },
  title: 'Planning',
  description: 'The secret budget',
  location: 'Room 2',
  allDay: false,
  startDate: '2027-03-01',
  endDate: '2027-03-01',
  startTime: '09:00',
  endTime: '10:30',
  canEdit: true,
  recurrence: null,
  occurrenceDate: '2027-03-01',
  isOrganizer: true,
  attendees: [
    { employee: { id: ID, firstName: 'Gustav', lastName: 'Guest' }, response: 'accepted' },
  ],
  myResponse: null,
  reminderMinutes: null,
  ...over,
});

describe('eventEntries', () => {
  it('takes title, time and place, and nothing else of an event', () => {
    const [entry] = eventEntries([event()], view);
    expect(entry).toEqual({
      uid: `event-${ID}`,
      title: 'Planning',
      when: { start: new Date('2027-03-01T07:00:00Z'), end: new Date('2027-03-01T08:30:00Z') },
      location: 'Room 2',
      busy: true,
      tentative: false,
      url: 'https://app.acme.eu/calendar?view=day&date=2027-03-01',
    });
    expect(JSON.stringify(entry)).not.toMatch(/secret|Gustav|Mia/);
  });

  it('keeps the local time of a series when the clocks change', () => {
    const weekly = { freq: 'weekly' as const, interval: 1, weekdays: [], until: null, count: null };
    const on = (date: string) =>
      event({ recurrence: weekly, startDate: date, endDate: date, occurrenceDate: date });
    const entries = eventEntries([on('2027-03-22'), on('2027-03-29')], view);
    // Sofia goes from UTC+2 to UTC+3 on 28 March 2027.
    expect(entries.map((e) => 'start' in e.when && e.when.start.toISOString())).toEqual([
      '2027-03-22T07:00:00.000Z',
      '2027-03-29T06:00:00.000Z',
    ]);
    // Each occurrence is an entry of its own, and stays it when it moves.
    expect(new Set(entries.map((e) => e.uid)).size).toBe(2);
  });

  it('ends after it starts, also when the clocks skip the beginning', () => {
    const [entry] = eventEntries(
      [
        event({
          startDate: '2027-03-28',
          endDate: '2027-03-28',
          startTime: '03:30',
          endTime: '04:15',
        }),
      ],
      view,
    );
    // 03:30 does not exist on that day: it is taken an hour later, after the planned end.
    expect(entry!.when).toEqual({
      start: new Date('2027-03-28T01:30:00Z'),
      end: new Date('2027-03-28T01:45:00Z'),
    });
  });

  it('shows whole days as free and keeps all of them', () => {
    const [entry] = eventEntries(
      [event({ allDay: true, startTime: null, endTime: null, endDate: '2027-03-03' })],
      view,
    );
    expect(entry).toMatchObject({ busy: false, when: { first: '2027-03-01', last: '2027-03-03' } });
  });

  it('leaves out a declined invitation and marks an open one', () => {
    const answers = ['accepted', 'declined', 'tentative', 'needs_action'] as const;
    const entries = eventEntries(
      answers.map((myResponse) => event({ title: myResponse, myResponse })),
      view,
    );
    expect(entries.map((e) => [e.title, e.tentative])).toEqual([
      ['accepted', false],
      ['tentative', true],
      ['needs_action', true],
    ]);
  });
});

describe('leaveEntries', () => {
  const leave = (startDate: string, endDate: string, halfDayStart = false, halfDayEnd = false) => ({
    id: ID,
    startDate,
    endDate,
    halfDayStart,
    halfDayEnd,
  });
  const short = (request: ReturnType<typeof leave>, locale: FeedView['locale'] = 'en') =>
    leaveEntries([request], { ...view, locale }).map((e) => [
      e.title,
      'first' in e.when && `${e.when.first}..${e.when.last}`,
      e.busy,
    ]);

  it('says that somebody is away, in their language, and never why', () => {
    expect(short(leave('2027-03-01', '2027-03-05'))).toEqual([
      ['Leave', '2027-03-01..2027-03-05', true],
    ]);
    expect(short(leave('2027-03-01', '2027-03-01'), 'de')[0]![0]).toBe('Abwesend');
    expect(short(leave('2027-03-01', '2027-03-01'), 'bg')[0]![0]).toBe('Отсъствие');
  });

  it('gives half days an entry of their own that leaves the day free', () => {
    expect(short(leave('2027-03-01', '2027-03-04', true, true))).toEqual([
      ['Leave (half a day)', '2027-03-01..2027-03-01', false],
      ['Leave', '2027-03-02..2027-03-03', true],
      ['Leave (half a day)', '2027-03-04..2027-03-04', false],
    ]);
  });

  it('handles a single half day and two halves side by side', () => {
    expect(short(leave('2027-03-01', '2027-03-01', true))).toEqual([
      ['Leave (half a day)', '2027-03-01..2027-03-01', false],
    ]);
    expect(short(leave('2027-03-01', '2027-03-01', false, true))).toHaveLength(1);
    expect(short(leave('2027-03-01', '2027-03-02', true, true))).toEqual([
      ['Leave (half a day)', '2027-03-01..2027-03-01', false],
      ['Leave (half a day)', '2027-03-02..2027-03-02', false],
    ]);
  });
});

describe('meetingEntries', () => {
  it('names the other person and nothing else', () => {
    const meeting: OneOnOneCalendarItem = {
      id: ID,
      other: { id: ID, firstName: 'Mia', lastName: 'Manager' },
      startDate: '2027-07-01',
      startTime: '23:30',
      endDate: '2027-07-02',
      endTime: '00:15',
      status: 'scheduled',
      repeatWeeks: 2,
    };
    expect(meetingEntries([meeting], view)).toEqual([
      {
        uid: `meeting-${ID}`,
        title: '1:1 with Mia Manager',
        when: { start: new Date('2027-07-01T20:30:00Z'), end: new Date('2027-07-01T21:15:00Z') },
        busy: true,
        url: `https://app.acme.eu/one-on-ones/${ID}`,
      },
    ]);
  });
});

describe('dayOffEntries', () => {
  const day = (over: Partial<Holiday>): Holiday => ({
    id: ID,
    date: '2027-08-02',
    key: null,
    name: 'Summer party',
    compensates: null,
    country: null,
    halfDay: false,
    ...over,
  });

  it('takes the days of the company inside the period, not the national ones', () => {
    const range = { from: '2027-08-02', to: '2027-08-31' };
    const entries = dayOffEntries(
      [
        day({}),
        day({ date: '2027-08-31', name: 'Last day' }),
        day({ date: '2027-08-01', name: 'Too early' }),
        day({ date: '2027-09-01', name: 'Too late' }),
        day({ id: null, key: 'bg.unification', name: null, date: '2027-08-06' }),
      ],
      range,
      view,
    );
    expect(entries.map((e) => e.title)).toEqual(['Summer party', 'Last day']);
    expect(entries[0]!.busy).toBe(false);
  });
});

describe('nearest', () => {
  const on = (...dates: string[]) =>
    eventEntries(
      dates.map((date) => event({ id: date, title: date, startDate: date, endDate: date })),
      view,
    );
  const kept = (entries: IcsEntry[], limit: number) =>
    nearest(entries, limit, '2027-03-01').map((entry) => entry.title);

  it('drops what is over before what is coming, the oldest first', () => {
    const entries = on('2027-04-01', '2027-01-01', '2027-03-01', '2027-02-01');
    expect(kept(entries, 9)).toEqual(['2027-01-01', '2027-02-01', '2027-03-01', '2027-04-01']);
    expect(kept(entries, 3)).toEqual(['2027-02-01', '2027-03-01', '2027-04-01']);
    expect(kept(entries, 2)).toEqual(['2027-03-01', '2027-04-01']);
    expect(kept(entries, 1)).toEqual(['2027-03-01']);
  });

  it('has an entry once that was read twice', () => {
    expect(kept([...on('2027-03-05'), ...on('2027-03-05', '2027-03-06')], 9)).toEqual([
      '2027-03-05',
      '2027-03-06',
    ]);
  });

  it('puts whole days and times in one order', () => {
    const entries = [
      ...eventEntries([event({ id: 'march', title: 'March' })], view),
      ...leaveEntries(
        [
          {
            id: ID,
            startDate: '2027-02-01',
            endDate: '2027-02-01',
            halfDayStart: false,
            halfDayEnd: false,
          },
        ],
        view,
      ),
      ...eventEntries(
        [event({ id: 'may', title: 'May', startDate: '2027-05-01', endDate: '2027-05-01' })],
        view,
      ),
    ];
    expect(kept(entries, 9)).toEqual(['Leave', 'March', 'May']);
  });
});
