import { describe, expect, it } from 'vitest';
import {
  byDueDate,
  dueChip,
  approvalUrgency,
  pieArcs,
  presenceSplit,
  ringPath,
  waitBucket,
  weekPace,
  workdayLoad,
  average,
  foldOthers,
  heatLevel,
  lanesBy,
  niceMax,
  OTHER_SLOT,
  percentOf,
  shares,
  slotOf,
  timelineSpans,
} from './chart-data';

describe('shares', () => {
  it('adds up to exactly 100', () => {
    expect(shares([1, 1, 1])).toEqual([34, 33, 33]);
    expect(shares([2, 1])).toEqual([67, 33]);
    expect(shares([5, 5])).toEqual([50, 50]);
    const many = shares([3, 7, 11, 13, 17, 19, 23]);
    expect(many.reduce((a, b) => a + b, 0)).toBe(100);
  });
  it('gives zero parts zero, also when rounding is handed out', () => {
    expect(shares([1, 0, 1, 1])).toEqual([34, 0, 33, 33]);
  });
  it('treats an empty or all-zero whole as nothing', () => {
    expect(shares([])).toEqual([]);
    expect(shares([0, 0])).toEqual([0, 0]);
  });
  it('ignores negative and non-finite values', () => {
    expect(shares([-5, 5, Number.NaN])).toEqual([0, 100, 0]);
  });
});

describe('foldOthers', () => {
  const parts = [
    { key: 'a', value: 10 },
    { key: 'b', value: 1 },
    { key: 'c', value: 8 },
    { key: 'd', value: 0 },
    { key: 'e', value: 3 },
  ];
  it('keeps everything that fits and drops zero parts', () => {
    expect(foldOthers(parts, 4)).toEqual({
      parts: [parts[0], parts[1], parts[2], parts[4]],
      other: 0,
    });
  });
  it('keeps the largest in their original order and folds the rest', () => {
    expect(foldOthers(parts, 3)).toEqual({ parts: [parts[0], parts[2]], other: 4 });
  });
  it('folds everything with a limit of one', () => {
    expect(foldOthers(parts, 1)).toEqual({ parts: [], other: 22 });
  });
});

describe('slotOf', () => {
  it('assigns the slots in a fixed order and folds past the last one', () => {
    expect([0, 1, 6].map(slotOf)).toEqual([1, 2, 7]);
    expect(slotOf(7)).toBe(OTHER_SLOT);
    expect(slotOf(-1)).toBe(OTHER_SLOT);
  });
});

describe('axis helpers', () => {
  it('rounds the axis top up to a clean number, including the target', () => {
    expect(niceMax([0])).toBe(1);
    expect(niceMax([])).toBe(1);
    expect(niceMax([7])).toBe(10);
    expect(niceMax([130, 90])).toBe(200);
    expect(niceMax([210])).toBe(250);
    expect(niceMax([300], 480)).toBe(500);
    expect(niceMax([1000])).toBe(1000);
  });
  it('averages and clamps shares of the axis', () => {
    expect(average([])).toBe(0);
    expect(average([2, 4, 9])).toBe(5);
    expect(percentOf(50, 200)).toBe(25);
    expect(percentOf(300, 200)).toBe(100);
    expect(percentOf(-1, 200)).toBe(0);
    expect(percentOf(5, 0)).toBe(0);
  });
});

describe('timelineSpans', () => {
  const days = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'];
  it('places ranges on the days and clips those that run past the edges', () => {
    expect(
      timelineSpans(
        [
          { from: '2026-12-23', to: '2026-12-24' },
          { from: '2026-12-18', to: '2026-12-21' },
          { from: '2026-12-25', to: '2027-01-03' },
        ],
        days,
      ),
    ).toEqual([
      { start: 0, end: 0, clippedStart: true, clippedEnd: false },
      { start: 2, end: 3, clippedStart: false, clippedEnd: false },
      { start: 4, end: 4, clippedStart: false, clippedEnd: true },
    ]);
  });
  it('drops ranges outside the days, reversed ranges and works with no days', () => {
    expect(timelineSpans([{ from: '2026-12-01', to: '2026-12-02' }], days)).toEqual([]);
    expect(timelineSpans([{ from: '2026-12-24', to: '2026-12-22' }], days)).toEqual([]);
    expect(timelineSpans([{ from: '2026-12-22', to: '2026-12-22' }], [])).toEqual([]);
  });
});

describe('lanesBy', () => {
  it('groups by key in first-seen order', () => {
    const items = [
      { who: 'b', n: 1 },
      { who: 'a', n: 2 },
      { who: 'b', n: 3 },
    ];
    expect(lanesBy(items, (i) => i.who)).toEqual([
      { key: 'b', items: [items[0], items[2]] },
      { key: 'a', items: [items[1]] },
    ]);
  });
});

describe('heatLevel', () => {
  it('maps day statuses to cells; leave and days off stay quiet', () => {
    expect(['free', 'busy', 'full', 'over'].map(heatLevel)).toEqual([
      'free',
      'busy',
      'full',
      'over',
    ]);
    expect(heatLevel('leave')).toBe('leave');
    expect(heatLevel('partly_leave')).toBe('leave');
    expect(heatLevel('off')).toBe('off');
    expect(heatLevel('something new')).toBe('off');
  });
});

describe('pieArcs', () => {
  it('covers the whole circle in order, skipping empty parts', () => {
    const arcs = pieArcs([30, 0, 10]);
    expect(arcs.map((a) => a.index)).toEqual([0, 2]);
    expect(arcs[0]!.start).toBe(0);
    expect(arcs[0]!.end).toBeCloseTo(270);
    expect(arcs[1]!.end).toBe(360);
    expect(arcs[0]!.path).toContain('A 50 50 0 1 1');
  });
  it('one part is the full circle; nothing is no slice', () => {
    expect(pieArcs([0, 5])).toEqual([expect.objectContaining({ index: 1, start: 0, end: 360 })]);
    expect(pieArcs([0, 0])).toEqual([]);
  });
});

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

describe('pieArcs with a hole (donut)', () => {
  it('draws ring segments: outer arc, a line in, the inner arc back', () => {
    const arcs = pieArcs([1, 1], 0.6);
    expect(arcs).toHaveLength(2);
    expect(arcs[0]!.path).toMatch(
      /^M 50\.000 0\.000 A 50 50 0 0 1 50\.000 100\.000 L 50\.000 80\.000 A 30 30 0 0 0 50\.000 20\.000 Z$/,
    );
    expect(arcs[0]!.path).not.toContain('M 50 50');
  });
  it('a single part is the full ring with its hole cut out', () => {
    const [arc] = pieArcs([0, 5], 0.6);
    expect(arc!.index).toBe(1);
    expect(arc!.path).toBe(ringPath(0.6));
    expect(ringPath(0.6)).toContain('M 50 20 A 30 30 0 1 0 50 80');
  });
  it('keeps the hole within 0 to 0.7 of the radius', () => {
    expect(ringPath(0)).toBe(ringPath(-1));
    expect(ringPath(5)).toBe(ringPath(0.7));
    expect(ringPath(Number.NaN)).toBe(ringPath(0));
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
