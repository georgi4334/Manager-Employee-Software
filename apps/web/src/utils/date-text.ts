const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** A real day written as `YYYY-MM-DD`. */
export function isValidDate(text: string): boolean {
  const match = DATE_PATTERN.exec(text);
  if (!match) return false;
  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** A time of the day written as `HH:MM`. */
export const isValidTime = (text: string): boolean => TIME_PATTERN.test(text);

/** Two digits: 7 → "07". */
export const pad = (n: number) => String(n).padStart(2, '0');
