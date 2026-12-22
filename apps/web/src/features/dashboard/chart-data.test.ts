import { describe, expect, it } from 'vitest';
import {
  byDueDate,
  dueChip,
  pieArcs,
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
