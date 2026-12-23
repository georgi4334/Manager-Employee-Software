import { zonedToUtc, type DateString } from '@intime/contracts';

const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;
const ONE_MINUTE_MS = 60 * 1000;

/**
 * The check-out the demo seed gives a record it left open on an earlier day (a run before that day was over):
 * an 8-hour day, but never past 23:59 of the record's own date in the workspace time zone, so it cannot reach into
 * the next day's record, and always after the check-in.
 */
export function staleCheckOut(checkInAt: Date, workDate: DateString, zone: string): Date {
  const eightHours = new Date(checkInAt.getTime() + EIGHT_HOURS_MS);
  const endOfDay = zonedToUtc(workDate, '23:59', zone);
  if (!endOfDay) return eightHours;
  if (endOfDay <= checkInAt) return new Date(checkInAt.getTime() + ONE_MINUTE_MS);
  return endOfDay < eightHours ? endOfDay : eightHours;
}
