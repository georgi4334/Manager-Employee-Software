import { describe, expect, it } from 'vitest';
import { isValidDate, isValidTime } from './date-text';

describe('validators', () => {
  it.each(['2026-02-28', '2028-02-29', '2026-12-31'])('accepts the date %s', (d) =>
    expect(isValidDate(d)).toBe(true),
  );
  it.each(['2026-02-30', '2026-13-01', '2026-1-1', '', 'abc', '2026-00-10'])(
    'refuses the date %j',
    (d) => expect(isValidDate(d)).toBe(false),
  );
  it.each(['00:00', '09:30', '23:59'])('accepts the time %s', (t) =>
    expect(isValidTime(t)).toBe(true),
  );
  it.each(['24:00', '9:30', '12:60', '', '12-30'])('refuses the time %j', (t) =>
    expect(isValidTime(t)).toBe(false),
  );
});
