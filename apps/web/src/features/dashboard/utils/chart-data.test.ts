import { describe, expect, it } from 'vitest';
import {
  average,
  foldOthers,
  heatLevel,
  niceMax,
  OTHER_SLOT,
  percentOf,
  shares,
  slotOf,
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
