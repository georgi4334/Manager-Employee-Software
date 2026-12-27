import type { Compare, TimeEntry } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { sheetDays } from './sheet-days';

const MONDAY = '2026-10-26';
const entry = (workDate: string, minutes: number | null) => ({ workDate, minutes }) as TimeEntry;
const week = (...entries: TimeEntry[]) => ({ weekStart: MONDAY, entries });
const presence = (
  date: string,
  o: Partial<Compare['days'][number]> = {},
): Compare['days'][number] => ({
  date,
  attendanceMinutes: 0,
  loggedMinutes: 0,
  onLeave: false,
  openRecord: false,
  flag: 'none',
  ...o,
});

describe('sheetDays', () => {
  it('lists Monday to Friday of an empty week, without presence when it is not offered', () => {
    const days = sheetDays(week());
    expect(days.map((d) => d.date)).toEqual([
      '2026-10-26',
      '2026-10-27',
      '2026-10-28',
      '2026-10-29',
      '2026-10-30',
    ]);
    expect(days.every((d) => d.logged === 0 && d.present === null)).toBe(true);
  });

  it('sums the entries of a day; a running timer has no minutes yet', () => {
    const [monday, tuesday] = sheetDays(
      week(entry(MONDAY, 90), entry(MONDAY, 30), entry('2026-10-27', null)),
    );
    expect(monday).toMatchObject({ logged: 120 });
    expect(monday?.entries).toHaveLength(2);
    expect(tuesday).toMatchObject({ logged: 0 });
    expect(tuesday?.entries).toHaveLength(1);
  });

  it('puts presence, leave, an open record and the difference next to the day', () => {
    const days = sheetDays(week(entry(MONDAY, 100)), {
      days: [
        presence(MONDAY, { attendanceMinutes: 480, flag: 'less_logged' }),
        presence('2026-10-27', { onLeave: true }),
        presence('2026-10-28', { openRecord: true }),
      ],
    });
    expect(days[0]).toMatchObject({ present: 480, flag: 'less_logged' });
    expect(days[1]).toMatchObject({ present: 0, onLeave: true });
    expect(days[2]).toMatchObject({ openRecord: true });
    expect(days[3]).toMatchObject({ present: 0, onLeave: false, flag: 'none' });
  });

  it.each([
    ['time was logged', [entry('2026-10-31', 60)], {}],
    ['the person was present', [], { attendanceMinutes: 60 }],
    ['the person was on leave', [], { onLeave: true }],
    ['a check-out is missing', [], { openRecord: true }],
  ])('shows a weekend day when %s', (_label, entries, o) => {
    const days = sheetDays(week(...entries), { days: [presence('2026-10-31', o)] });
    expect(days.map((d) => d.date)).toContain('2026-10-31');
    expect(days.map((d) => d.date)).not.toContain('2026-11-01');
  });
});
