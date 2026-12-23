/** `@db.Date` columns hold UTC midnight; the API speaks `YYYY-MM-DD`. */
export const dateOut = (date: Date): string => date.toISOString().slice(0, 10);
export const dateIn = (value: string): Date => new Date(`${value}T00:00:00Z`);
export const escapeLike = (word: string): string => word.replace(/[\\%_]/g, '\\$&');
