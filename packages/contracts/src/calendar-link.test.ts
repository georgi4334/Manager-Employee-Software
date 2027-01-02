import { describe, expect, it } from 'vitest';
import {
  CALENDAR_LINK_PARTS,
  createCalendarLinkRequestSchema,
  updateCalendarLinkRequestSchema,
} from './calendar-link.js';

describe('calendar link requests', () => {
  const ok = (body: unknown) => createCalendarLinkRequestSchema.safeParse(body).success;

  it('takes a known calendar and at least one part', () => {
    expect(ok({ kind: 'google', parts: ['events'] })).toBe(true);
    expect(ok({ kind: 'other', parts: [...CALENDAR_LINK_PARTS] })).toBe(true);
  });

  it('refuses an unknown calendar or part, none, a repeated one and anything else', () => {
    expect(ok({ kind: 'yahoo', parts: ['events'] })).toBe(false);
    expect(ok({ kind: 'google', parts: ['salary'] })).toBe(false);
    expect(ok({ kind: 'google', parts: [] })).toBe(false);
    expect(ok({ kind: 'google', parts: ['events', 'events'] })).toBe(false);
    expect(ok({ kind: 'google' })).toBe(false);
    // Nobody makes a link for somebody else.
    expect(ok({ kind: 'google', parts: ['events'], userId: 'x' })).toBe(false);
  });

  it('changes the parts only', () => {
    expect(updateCalendarLinkRequestSchema.safeParse({ parts: ['leave'] }).success).toBe(true);
    expect(
      updateCalendarLinkRequestSchema.safeParse({ parts: ['leave'], kind: 'apple' }).success,
    ).toBe(false);
  });
});
