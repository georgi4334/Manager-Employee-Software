/**
 * Days as the workspace counts them. `start-api.mjs` creates it in this time zone, where a new day starts two or three
 * hours before it does in UTC, the clock of the CI runners.
 */
const WORKSPACE_TIMEZONE = 'Europe/Sofia';

/** Today plus `n` days, as yyyy-mm-dd. */
export function inDays(n: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: WORKSPACE_TIMEZONE }).format();
  const day = new Date(`${today}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + n);
  return day.toISOString().slice(0, 10);
}

/** The first Monday that is at least `n` days ahead, and the Tuesday after it. */
export function mondayAndTuesday(n: number): { from: string; to: string } {
  let ahead = n;
  while (new Date(`${inDays(ahead)}T00:00:00Z`).getUTCDay() !== 1) ahead += 1;
  return { from: inDays(ahead), to: inDays(ahead + 1) };
}
