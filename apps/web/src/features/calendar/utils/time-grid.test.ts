import { describe, expect, it } from 'vitest';
import type { CalendarItem } from './items';
import { isWeekend, layoutDay, layoutSpans, minutesOf, segmentOf, spanRows } from './time-grid';

const item = (key: string, over: Partial<CalendarItem> = {}): CalendarItem => ({
  key,
  kind: 'personal',
  title: key,
  startDate: '2026-10-27',
  endDate: '2026-10-27',
  allDay: false,
  startTime: '09:00',
  endTime: '10:00',
  ...over,
});

describe('minutesOf', () => {
  it.each([
    ['00:00', 0],
    ['09:30', 570],
    ['23:59', 1439],
  ])('%s is %i', (time, minutes) => expect(minutesOf(time)).toBe(minutes));
});

describe('segmentOf', () => {
  it('places a timed event on its day', () => {
    expect(segmentOf(item('a'), '2026-10-27')).toEqual({ start: 540, end: 600 });
  });
  it('ignores all-day items and other days', () => {
    expect(
      segmentOf(item('a', { allDay: true, startTime: null, endTime: null }), '2026-10-27'),
    ).toBeNull();
    expect(segmentOf(item('a'), '2026-10-28')).toBeNull();
  });
  it('cuts an event over midnight per day', () => {
    const late = item('late', { endDate: '2026-10-29', startTime: '22:00', endTime: '02:00' });
    expect(segmentOf(late, '2026-10-27')).toEqual({ start: 1320, end: 1440 });
    expect(segmentOf(late, '2026-10-28')).toEqual({ start: 0, end: 1440 });
    expect(segmentOf(late, '2026-10-29')).toEqual({ start: 0, end: 120 });
  });
  it('gives a zero-length event a visible minimum', () => {
    expect(segmentOf(item('z', { endTime: '09:00' }), '2026-10-27')).toEqual({
      start: 540,
      end: 555,
    });
  });
  it('drops a day where nothing remains (ends at midnight)', () => {
    expect(
      segmentOf(
        item('m', { endDate: '2026-10-28', startTime: '22:00', endTime: '00:00' }),
        '2026-10-28',
      ),
    ).toBeNull();
  });
});

describe('layoutDay', () => {
  it('gives separate events the full width', () => {
    const out = layoutDay(
      [item('a'), item('b', { startTime: '11:00', endTime: '12:00' })],
      '2026-10-27',
    );
    expect(out.map((s) => [s.item.key, s.lane, s.lanes])).toEqual([
      ['a', 0, 1],
      ['b', 0, 1],
    ]);
  });
  it('puts overlapping events side by side and reuses a free lane', () => {
    const out = layoutDay(
      [
        item('a', { startTime: '09:00', endTime: '11:00' }),
        item('b', { startTime: '09:30', endTime: '10:00' }),
        item('c', { startTime: '10:00', endTime: '10:30' }),
      ],
      '2026-10-27',
    );
    expect(out.map((s) => [s.item.key, s.lane, s.lanes])).toEqual([
      ['a', 0, 2],
      ['b', 1, 2],
      ['c', 1, 2],
    ]);
  });
  it('treats touching events as not overlapping', () => {
    const out = layoutDay(
      [item('a'), item('b', { startTime: '10:00', endTime: '11:00' })],
      '2026-10-27',
    );
    expect(out.every((s) => s.lanes === 1)).toBe(true);
  });
  it('leaves out all-day items', () => {
    expect(
      layoutDay([item('h', { allDay: true, startTime: null, endTime: null })], '2026-10-27'),
    ).toEqual([]);
  });
});

describe('layoutSpans', () => {
  const days = ['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29'];
  const whole = (key: string, startDate: string, endDate = startDate) =>
    item(key, { allDay: true, startTime: null, endTime: null, startDate, endDate });

  it('covers its days with one bar and stacks what overlaps in the first free row', () => {
    const spans = layoutSpans(
      [
        whole('c', '2026-10-29'),
        whole('b', '2026-10-27'),
        whole('a', '2026-10-26', '2026-10-28'),
        item('timed'),
      ],
      days,
    );
    expect(spans.map((s) => [s.item.key, s.from, s.to, s.lane])).toEqual([
      ['a', 0, 2, 0],
      ['b', 1, 1, 1],
      ['c', 3, 3, 0],
    ]);
  });

  it('cuts at the shown days and says that it goes on', () => {
    expect(layoutSpans([whole('a', '2026-10-20', '2026-11-05')], days)).toMatchObject([
      { from: 0, to: 3, before: true, after: true },
    ]);
    expect(layoutSpans([whole('a', '2026-10-30')], days)).toEqual([]);
    expect(layoutSpans([whole('a', '2026-10-27')], [])).toEqual([]);
  });
});

describe('spanRows', () => {
  const days = ['2026-10-26', '2026-10-27', '2026-10-28'];
  const stack = (n: number) =>
    layoutSpans(
      Array.from({ length: n }, (_, i) =>
        item(`k${i}`, { allDay: true, startTime: null, endTime: null }),
      ),
      days,
    );

  it.each([
    [0, 0, 1],
    [1, 1, 1],
    [2, 2, 2],
  ])('shows %i stacked items as they are', (count, shown, rows) => {
    const result = spanRows(stack(count), 3, false);
    expect(result).toMatchObject({ rows, folds: false, hidden: [0, 0, 0] });
    expect(result.shown).toHaveLength(shown);
  });

  it('keeps one row of bars and counts the rest on their own days', () => {
    const result = spanRows(stack(3), 3, false);
    expect(result).toMatchObject({ rows: 2, folds: true, hidden: [0, 2, 0] });
    expect(result.shown.map((s) => s.item.key)).toEqual(['k0']);
  });

  it('shows everything when open', () => {
    const result = spanRows(stack(5), 3, true);
    expect(result).toMatchObject({ rows: 5, folds: true, hidden: [0, 0, 0] });
    expect(result.shown).toHaveLength(5);
  });
});

describe('isWeekend', () => {
  it.each([
    ['2026-10-31', true],
    ['2026-11-01', true],
    ['2026-11-02', false],
    ['2026-10-30', false],
  ])('%s weekend: %s', (date, weekend) => expect(isWeekend(date)).toBe(weekend));
});
