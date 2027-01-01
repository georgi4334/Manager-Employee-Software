import { describe, expect, it } from 'vitest';
import {
  ONE_ON_ONE_AHEAD_DAYS,
  createOneOnOneRequestSchema,
  oneOnOneCalendarQuerySchema,
  oneOnOneDates,
  oneOnOneModeQuerySchema,
  oneOnOneReminderDate,
  oneOnOneReminderDue,
  oneOnOneRepeats,
  oneOnOneStatus,
  seriesInstant,
} from './one-on-ones.js';
import { addDays, weekday } from './dates.js';
import { utcToZoned, zonedToUtc } from './zoned-time.js';

// Series, reminders and "held" of 1:1 meetings (docs/adr/0052-one-on-ones-in-the-calendar.md).
const ZONE = 'Europe/Sofia';

describe('oneOnOneStatus', () => {
  it.each([
    ['scheduled', '2027-01-11', 'done'],
    ['scheduled', '2027-01-12', 'scheduled'], // on its own day the notes are still written
    ['scheduled', '2027-01-13', 'scheduled'],
    ['cancelled', '2027-01-11', 'cancelled'],
    ['done', '2027-01-13', 'done'],
  ] as const)('%s on %s is %s (today 2027-01-12)', (stored, date, expected) => {
    expect(oneOnOneStatus(stored, date, '2027-01-12')).toBe(expected);
  });
});

describe('oneOnOneDates', () => {
  it.each([
    [1, 12],
    [2, 6],
    [4, 3],
  ])('every %i weeks: %i more dates on the same weekday', (intervalWeeks, count) => {
    const dates = oneOnOneDates(
      { startDate: '2026-12-15', intervalWeeks },
      '2026-12-15',
      '2026-12-15',
    );
    expect(dates).toHaveLength(count); // over the end of the year
    expect(dates[0]).toBe(addDays('2026-12-15', intervalWeeks * 7));
    expect(new Set(dates.map(weekday))).toEqual(new Set([weekday('2026-12-15')]));
    expect(dates.at(-1)! <= addDays('2026-12-15', ONE_ON_ONE_AHEAD_DAYS)).toBe(true);
  });

  it('adds only what is missing, and nothing twice', () => {
    const series = { startDate: '2027-01-04', intervalWeeks: 1 };
    const all = oneOnOneDates(series, '2027-01-04', '2027-01-04');
    expect(oneOnOneDates(series, all.at(-1)!, '2027-01-04')).toEqual([]);
    expect(oneOnOneDates(series, all.at(-1)!, '2027-01-11')).toEqual([addDays(all.at(-1)!, 7)]);
  });

  it('starts from today after a long pause and keeps the rhythm', () => {
    const dates = oneOnOneDates(
      { startDate: '2027-01-04', intervalWeeks: 2 },
      '2027-03-29',
      '2027-09-01',
    );
    expect(dates[0]).toBe('2027-09-13'); // 36 weeks after the start, not 2027-04-12
    expect(dates.every((date) => date >= '2027-09-01')).toBe(true);
  });

  it('has nothing to add while the first meeting is further away than meetings exist', () => {
    expect(
      oneOnOneDates({ startDate: '2027-09-06', intervalWeeks: 1 }, '2027-09-06', '2027-01-04'),
    ).toEqual([]);
  });
});

describe('oneOnOneRepeats', () => {
  it.each([
    [null, '2027-01-04', true],
    ['2027-01-17', '2027-01-04', false], // ended the day before the 18th
    ['2027-01-18', '2027-01-04', true],
    ['2027-01-03', '2027-01-04', false],
  ])('ended %s, meeting of %s: %s', (endedOn, seriesDate, expected) => {
    expect(oneOnOneRepeats({ intervalWeeks: 2, endedOn }, seriesDate)).toBe(expected);
  });
});

describe('seriesInstant', () => {
  it('keeps the clock time in summer and winter', () => {
    for (const date of ['2027-03-22', '2027-03-29', '2027-10-25', '2027-11-01']) {
      expect(utcToZoned(seriesInstant(date, '10:00', ZONE), ZONE)).toEqual({ date, time: '10:00' });
    }
  });

  it('takes a time the clocks skip an hour later', () => {
    expect(zonedToUtc('2027-03-28', '03:30', ZONE)).toBeNull();
    expect(utcToZoned(seriesInstant('2027-03-28', '03:30', ZONE), ZONE)).toEqual({
      date: '2027-03-28',
      time: '04:30',
    });
  });
});

describe('the reminder', () => {
  it.each([
    ['2027-01-13', '2027-01-12'], // Wednesday
    ['2027-01-11', '2027-01-08'], // Monday: on Friday
    ['2027-01-10', '2027-01-08'], // Sunday
    ['2027-01-09', '2027-01-08'], // Saturday
  ])('of %s goes out on %s', (date, expected) => {
    expect(oneOnOneReminderDate(date)).toBe(expected);
  });

  const meeting = (date: string, time: string) => ({
    date,
    time,
    startsAt: zonedToUtc(date, time, ZONE)!,
  });
  const at = (date: string, time: string) => zonedToUtc(date, time, ZONE)!;

  it('is due from the same time of the reminder day until the start', () => {
    const wednesday = meeting('2027-01-13', '10:00');
    expect(oneOnOneReminderDue(wednesday, ZONE, at('2027-01-12', '09:59'))).toBe(false);
    expect(oneOnOneReminderDue(wednesday, ZONE, at('2027-01-12', '10:00'))).toBe(true);
    expect(oneOnOneReminderDue(wednesday, ZONE, at('2027-01-13', '09:59'))).toBe(true);
    expect(oneOnOneReminderDue(wednesday, ZONE, at('2027-01-13', '10:00'))).toBe(false);
  });

  it('is due on Friday for a Monday, also when the clocks change in between', () => {
    const monday = meeting('2027-03-29', '10:00');
    expect(oneOnOneReminderDue(monday, ZONE, at('2027-03-26', '09:59'))).toBe(false);
    expect(oneOnOneReminderDue(monday, ZONE, at('2027-03-26', '10:00'))).toBe(true);
    expect(oneOnOneReminderDue(monday, ZONE, at('2027-03-28', '12:00'))).toBe(true);
  });
});

describe('the request schemas', () => {
  const base = { date: '2027-01-12', time: '10:00' };

  it('repeats every 1, 2 or 4 weeks or not at all', () => {
    expect(createOneOnOneRequestSchema.parse(base).repeatWeeks).toBeUndefined();
    for (const repeatWeeks of [1, 2, 4]) {
      expect(createOneOnOneRequestSchema.parse({ ...base, repeatWeeks })).toMatchObject({
        repeatWeeks,
      });
    }
    for (const repeatWeeks of [0, 3, 52, '2', null]) {
      expect(createOneOnOneRequestSchema.safeParse({ ...base, repeatWeeks }).success).toBe(false);
    }
  });

  it('changes one meeting unless asked for the later ones too', () => {
    expect(oneOnOneModeQuerySchema.parse({})).toEqual({ mode: 'this' });
    expect(oneOnOneModeQuerySchema.parse({ mode: 'following' })).toEqual({ mode: 'following' });
    expect(oneOnOneModeQuerySchema.safeParse({ mode: 'all' }).success).toBe(false);
  });

  it('limits the calendar window to 93 days', () => {
    const window = (from: string, to: string) =>
      oneOnOneCalendarQuerySchema.safeParse({ from, to }).success;
    expect(window('2027-01-01', '2027-04-03')).toBe(true);
    expect(window('2027-01-01', '2027-04-04')).toBe(false);
    expect(window('2027-01-02', '2027-01-01')).toBe(false);
  });
});
