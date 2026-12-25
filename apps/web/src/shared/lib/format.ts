import { INTL_LOCALES, isLanguage, DEFAULT_LANGUAGE } from '@/i18n/languages';

function intlLocale(language: string): string {
  return INTL_LOCALES[isLanguage(language) ? language : DEFAULT_LANGUAGE];
}

/** Locale-aware date, e.g. 21/10/2026 (en), 21.10.2026 (de), 21.10.2026 г. (bg). Invalid dates yield "". */
export function formatDate(
  value: Date | string | number,
  language: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' },
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(intlLocale(language), options).format(date);
}

/** A calendar date ("YYYY-MM-DD") shown in the user's language; never shifted by the time zone. */
export function formatDay(
  date: string,
  language: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' },
): string {
  return formatDate(`${date}T00:00:00Z`, language, { ...options, timeZone: 'UTC' });
}

export function formatNumber(
  value: number,
  language: string,
  options?: Intl.NumberFormatOptions,
): string {
  if (!Number.isFinite(value)) return '';
  return new Intl.NumberFormat(intlLocale(language), options).format(value);
}

/** An amount in minor units (cents) as money in the language's own style: 3 500,00 € / €3,500.00. */
export function formatMoney(minor: number, currency: string, language: string): string {
  return formatNumber(minor / 100, language, { style: 'currency', currency });
}

/** A country's name in the user's language; a code without one is shown as it is. */
export function formatCountry(code: string, language: string): string {
  try {
    return new Intl.DisplayNames(intlLocale(language), { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** "HR, Manager and Employee" / "HR, Manager und Employee": a list in the language's own style. */
export function formatList(items: readonly string[], language: string): string {
  return new Intl.ListFormat(intlLocale(language), { style: 'long', type: 'conjunction' }).format(
    items,
  );
}

const RELATIVE_STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['second', 60],
  ['minute', 60],
  ['hour', 24],
  ['day', 7],
  ['week', 4.35],
  ['month', 12],
  ['year', Infinity],
];

/** "2 hr ago", "vor 2 Std.", "преди 2 ч." in the largest fitting unit; "yesterday" for one day. Invalid dates yield "". */
export function formatRelative(
  value: Date | string | number,
  language: string,
  now: Date = new Date(),
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const format = new Intl.RelativeTimeFormat(intlLocale(language), {
    numeric: 'auto',
    style: 'short',
  });
  let amount = (date.getTime() - now.getTime()) / 1000;
  for (const [unit, size] of RELATIVE_STEPS) {
    if (Math.abs(amount) < size) return format.format(Math.round(amount), unit);
    amount /= size;
  }
  return '';
}
