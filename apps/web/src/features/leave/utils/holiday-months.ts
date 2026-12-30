import { isWeekend, type Holiday } from '@intime/contracts';

export interface HolidayMonth {
  /** `YYYY-MM` */
  month: string;
  days: { holiday: Holiday; weekend: boolean }[];
}

/** The days of a year by month, in order; months without a day are left out. */
export function holidayMonths(holidays: readonly Holiday[]): HolidayMonth[] {
  const months = new Map<string, HolidayMonth>();
  for (const holiday of [...holidays].sort((a, b) => a.date.localeCompare(b.date))) {
    const month = holiday.date.slice(0, 7);
    const group = months.get(month) ?? { month, days: [] };
    group.days.push({ holiday, weekend: isWeekend(holiday.date) });
    months.set(month, group);
  }
  return [...months.values()];
}

/** How many days are national, how many the company added, and how many of all fall on a weekend. */
export function holidayCounts(holidays: readonly Holiday[]) {
  const company = holidays.filter((h) => h.id !== null).length;
  return {
    national: holidays.length - company,
    company,
    weekend: holidays.filter((h) => isWeekend(h.date)).length,
  };
}
