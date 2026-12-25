import type { Holiday } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { holidayCounts, holidayMonths } from './holiday-months';

const day = (date: string, id: string | null = null): Holiday => ({
  id,
  date,
  key: id ? null : 'BG.new_year',
  name: id ? 'Company day' : null,
  compensates: null,
  country: id ? null : 'BG',
  halfDay: false,
});

describe('holidayMonths', () => {
  it('puts months and days in order and leaves out months without a day', () => {
    const months = holidayMonths([day('2026-12-24'), day('2026-03-03'), day('2026-12-01')]);
    expect(months.map((m) => m.month)).toEqual(['2026-03', '2026-12']);
    expect(months[1]!.days.map((d) => d.holiday.date)).toEqual(['2026-12-01', '2026-12-24']);
  });

  it('marks Saturdays and Sundays, not the days beside them', () => {
    const days = holidayMonths(
      ['2026-05-22', '2026-05-23', '2026-05-24', '2026-05-25'].map((d) => day(d)),
    )[0]!.days;
    expect(days.map((d) => d.weekend)).toEqual([false, true, true, false]);
  });

  it('keeps two holidays on the same day', () => {
    expect(holidayMonths([day('2026-12-24'), day('2026-12-24', 'x')])[0]!.days).toHaveLength(2);
  });

  it('is empty for a year without holidays', () => {
    expect(holidayMonths([])).toEqual([]);
    expect(holidayCounts([])).toEqual({ national: 0, company: 0, weekend: 0 });
  });
});

describe('holidayCounts', () => {
  it('counts national and company days apart, and weekends of both', () => {
    expect(holidayCounts([day('2026-05-24'), day('2026-05-25'), day('2026-05-30', 'x')])).toEqual({
      national: 2,
      company: 1,
      weekend: 2,
    });
  });
});
