import { describe, expect, it } from 'vitest';
import { lanesBy, timelineSpans } from './timeline-data';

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
