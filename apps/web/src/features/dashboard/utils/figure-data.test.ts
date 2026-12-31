import { describe, expect, it } from 'vitest';
import {
  approvalUrgency,
  byDueDate,
  dueChip,
  presenceSplit,
  waitBucket,
  weekPace,
  workdayLoad,
} from './figure-data';

describe('dueChip', () => {
  it('reads overdue, today, tomorrow, a date or nothing', () => {
    expect(dueChip('2026-12-19', '2026-12-22')).toEqual({ kind: 'overdue', days: 3 });
    expect(dueChip('2026-12-22', '2026-12-22')).toEqual({ kind: 'today' });
    expect(dueChip('2026-12-23', '2026-12-22')).toEqual({ kind: 'tomorrow' });
    expect(dueChip('2027-01-05', '2026-12-22')).toEqual({ kind: 'date', date: '2027-01-05' });
    expect(dueChip(null, '2026-12-22')).toEqual({ kind: 'none' });
  });
  it('sorts by due date with undated last', () => {
    const list = [{ dueDate: null }, { dueDate: '2026-12-30' }, { dueDate: '2026-12-01' }];
    expect([...list].sort(byDueDate).map((t) => t.dueDate)).toEqual([
      '2026-12-01',
      '2026-12-30',
      null,
    ]);
  });
});

describe('presenceSplit', () => {
  it('counts states, and the work mode of the people who are in', () => {
    const split = presenceSplit([
      { state: 'working', mode: 'office' },
      { state: 'working', mode: 'remote' },
      { state: 'done', mode: 'office' },
      { state: 'leave', mode: null },
      { state: 'none', mode: null },
      { state: 'working', mode: null },
    ]);
    expect(split).toEqual({
      working: 3,
      done: 1,
      leave: 1,
      none: 1,
      in: 4,
      modes: { office: 2, remote: 1, field: 0 },
    });
  });
  it('gives zeros for an empty day', () => {
    expect(presenceSplit([]).in).toBe(0);
  });
});

describe('approvalUrgency', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  const at = (daysAgo: number) => new Date(now - daysAgo * 864e5).toISOString();
  it('counts requests starting within a week and buckets them by waiting time', () => {
    const u = approvalUrgency(
      [
        { startDate: '2026-12-23', createdAt: at(0.5) },
        { startDate: '2026-12-29', createdAt: at(3) },
        { startDate: '2026-12-30', createdAt: at(6) },
        { startDate: '2026-12-20', createdAt: at(9) },
      ],
      '2026-12-22',
      now,
    );
    expect(u.soon).toBe(3);
    expect(u.oldestDays).toBe(9);
    expect(u.buckets).toEqual({ fresh: 1, waiting: 1, late: 2 });
  });
  it('has no oldest without requests, and never a negative wait', () => {
    expect(approvalUrgency([], '2026-12-22', now).oldestDays).toBeNull();
    const ahead = approvalUrgency(
      [{ startDate: '2027-02-01', createdAt: at(-1) }],
      '2026-12-22',
      now,
    );
    expect(ahead).toEqual({ soon: 0, oldestDays: 0, buckets: { fresh: 1, waiting: 0, late: 0 } });
  });
  it('puts the bucket edges at 2 and 5 days', () => {
    expect([0, 1, 2, 5, 6].map(waitBucket)).toEqual([
      'fresh',
      'fresh',
      'waiting',
      'waiting',
      'late',
    ]);
  });
});

describe('weekPace', () => {
  const days = [
    '2026-12-21',
    '2026-12-22',
    '2026-12-23',
    '2026-12-24',
    '2026-12-25',
    '2026-12-26',
    '2026-12-27',
  ].map((date, i) => ({ date, target: i < 5 ? 480 : 0 }));
  it('expects the days before today; today is still open', () => {
    expect(weekPace(400, days, '2026-12-22')).toEqual({
      target: 2400,
      expected: 480,
      onPace: false,
    });
    expect(weekPace(480, days, '2026-12-22').onPace).toBe(true);
  });
  it('is on pace on Monday and expects the whole week after it', () => {
    expect(weekPace(0, days, '2026-12-21').onPace).toBe(true);
    expect(weekPace(0, days, '2026-12-28').expected).toBe(2400);
  });
});

describe('workdayLoad', () => {
  const day = (date: string, plannedMinutes: number, availableMinutes: number) => ({
    date,
    plannedMinutes,
    availableMinutes,
  });
  it('sums people per day and leaves out weekends nobody works', () => {
    const load = workdayLoad([
      { days: [day('2026-12-25', 240, 480), day('2026-12-26', 0, 0), day('2026-12-27', 0, 0)] },
      { days: [day('2026-12-25', 600, 480), day('2026-12-26', 0, 0), day('2026-12-27', 60, 120)] },
    ]);
    expect(load).toEqual([
      { date: '2026-12-25', planned: 840, available: 960, percent: 88 },
      { date: '2026-12-27', planned: 60, available: 120, percent: 50 },
    ]);
  });
  it('keeps a weekday without available time at 0 % and gives nothing for nobody', () => {
    expect(workdayLoad([{ days: [day('2026-12-24', 0, 0)] }])).toEqual([
      { date: '2026-12-24', planned: 0, available: 0, percent: 0 },
    ]);
    expect(workdayLoad([])).toEqual([]);
  });
});
