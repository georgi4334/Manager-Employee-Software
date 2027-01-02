import { z } from 'zod';

/** InTime in another calendar, with a private address (docs/adr/0054-calendar-link.md). */

/** Where it is shown. It only chooses the name and the instructions on the page. */
export const CALENDAR_LINK_KINDS = ['google', 'outlook', 'apple', 'other'] as const;
export type CalendarLinkKind = (typeof CALENDAR_LINK_KINDS)[number];

/** What is in it: events, own leave, own 1:1s and the company's own days off. */
export const CALENDAR_LINK_PARTS = ['events', 'leave', 'meetings', 'days_off'] as const;
export type CalendarLinkPart = (typeof CALENDAR_LINK_PARTS)[number];

/** Each calendar has its own address, so one can end without the others. */
export const MAX_CALENDAR_LINKS = 5;

const parts = z
  .array(z.enum(CALENDAR_LINK_PARTS))
  .min(1, { error: 'required' })
  .max(CALENDAR_LINK_PARTS.length)
  .refine((list) => new Set(list).size === list.length, { error: 'duplicate' });

export const createCalendarLinkRequestSchema = z
  .object({ kind: z.enum(CALENDAR_LINK_KINDS), parts })
  .strict();
export type CreateCalendarLinkRequest = z.infer<typeof createCalendarLinkRequestSchema>;

export const updateCalendarLinkRequestSchema = z.object({ parts }).strict();
export type UpdateCalendarLinkRequest = z.infer<typeof updateCalendarLinkRequestSchema>;

/** A connected calendar, without its address: that is shown once, when it is made. */
export const calendarLinkSchema = z.object({
  id: z.uuid(),
  kind: z.enum(CALENDAR_LINK_KINDS),
  parts: z.array(z.enum(CALENDAR_LINK_PARTS)),
  createdAt: z.string(),
  /** When the other calendar last looked; null = not yet. */
  lastReadAt: z.string().nullable(),
});
export type CalendarLink = z.infer<typeof calendarLinkSchema>;

export const calendarLinkListSchema = z.object({
  /** Whether the company allows calendar links (workspace settings). */
  enabled: z.boolean(),
  items: z.array(calendarLinkSchema),
});
export type CalendarLinkList = z.infer<typeof calendarLinkListSchema>;

/** The only answer that carries the address. */
export const calendarLinkCreatedSchema = z.object({ link: calendarLinkSchema, address: z.url() });
export type CalendarLinkCreated = z.infer<typeof calendarLinkCreatedSchema>;
