import { z } from 'zod';
import { eventQuerySchema, eventReminderDue } from './calendar.js';
import { addDays, isWeekend, type DateString } from './dates.js';
import { dateOnlySchema } from './employees.js';
import { occurrenceStarts } from './recurrence.js';
import { zonedToUtc } from './zoned-time.js';

export const ONE_ON_ONE_STATUSES = ['scheduled', 'done', 'cancelled'] as const;
export type OneOnOneStatus = (typeof ONE_ON_ONE_STATUSES)[number];

export const MIN_ONE_ON_ONE_MINUTES = 15;
export const MAX_ONE_ON_ONE_MINUTES = 240;
export const DEFAULT_ONE_ON_ONE_MINUTES = 30;
export const MAX_ONE_ON_ONE_AGENDA = 1000;
export const MAX_ONE_ON_ONE_NOTES = 2000;
export const MAX_ACTION_TITLE = 120;
export const MAX_ACTION_ITEMS = 20;
/** A 1:1 repeats every 1, 2 or 4 weeks (docs/adr/0052-one-on-ones-in-the-calendar.md). */
export const ONE_ON_ONE_INTERVALS = [1, 2, 4] as const;
export type OneOnOneInterval = (typeof ONE_ON_ONE_INTERVALS)[number];
/** The meetings of a series exist this many days ahead. */
export const ONE_ON_ONE_AHEAD_DAYS = 84;
/** Open action items of earlier meetings shown in the next one. */
export const MAX_ITEMS_FROM_BEFORE = 20;
export const ONE_ON_ONE_MODES = ['this', 'following'] as const;
export type OneOnOneMode = (typeof ONE_ON_ONE_MODES)[number];

/** An action item is overdue when it is not done and its due date has passed (workspace time zone). */
export const isActionItemOverdue = (
  item: { dueDate: string | null; done: boolean },
  today: string,
): boolean => !item.done && item.dueDate !== null && item.dueDate < today;

// ----- series, reminders and "held" (ADR 0052) ---------------------------------------------------

/** A planned meeting counts as held from the next day on; `date` and `today` are workspace dates. */
export const oneOnOneStatus = (
  stored: OneOnOneStatus,
  date: DateString,
  today: DateString,
): OneOnOneStatus => (stored === 'scheduled' && date < today ? 'done' : stored);

/**
 * The dates a series still has to create: after the `last` one it has, from today on (never in the past, where a
 * meeting would count as held) and as far ahead as meetings exist.
 */
export function oneOnOneDates(
  series: { startDate: DateString; intervalWeeks: number },
  last: DateString | null,
  today: DateString,
): DateString[] {
  const next = last === null ? series.startDate : addDays(last, 1);
  return occurrenceStarts(
    series.startDate,
    { freq: 'weekly', interval: series.intervalWeeks, weekdays: [], until: null, count: null },
    next > today ? next : today,
    addDays(today, ONE_ON_ONE_AHEAD_DAYS),
  );
}

/** Whether a later meeting follows in the series, so that "this and all later ones" means something. */
export const oneOnOneRepeats = (
  series: { intervalWeeks: number; endedOn: DateString | null },
  seriesDate: DateString,
): boolean =>
  series.endedOn === null || addDays(seriesDate, series.intervalWeeks * 7) <= series.endedOn;

/**
 * The instant of a local time, for dates nobody typed: a time the clocks skip on that day is taken an hour later, like
 * 24 hours after the same time on the day before.
 */
export function seriesInstant(date: DateString, time: string, zone: string): Date {
  const at = zonedToUtc(date, time, zone);
  if (at) return at;
  const before = zonedToUtc(addDays(date, -1), time, zone);
  return before ? new Date(before.getTime() + 86_400_000) : new Date(`${date}T${time}:00Z`);
}

/** The day both people are reminded on: the day before, or the Friday before when that is a weekend. */
export function oneOnOneReminderDate(date: DateString): DateString {
  let day = addDays(date, -1);
  while (isWeekend(day)) day = addDays(day, -1);
  return day;
}

/** Due from the time of the meeting on its reminder day until the meeting starts; never after it. */
export function oneOnOneReminderDue(
  meeting: { date: DateString; time: string; startsAt: Date },
  zone: string,
  now: Date,
): boolean {
  const from = seriesInstant(oneOnOneReminderDate(meeting.date), meeting.time, zone);
  const start = meeting.startsAt.getTime();
  return eventReminderDue(start, (start - from.getTime()) / 60_000, now.getTime());
}

// ----- requests --------------------------------------------------------------------------------

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: 'invalidTime' });
const duration = z
  .number()
  .int()
  .min(MIN_ONE_ON_ONE_MINUTES, { error: 'invalid' })
  .max(MAX_ONE_ON_ONE_MINUTES, { error: 'invalid' });
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: 'tooLong' })
    .transform((v) => (v === '' ? undefined : v));
const clearableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: 'tooLong' })
    .transform((v) => (v === '' ? null : v))
    .nullable();

export const createOneOnOneRequestSchema = z
  .object({
    /** The report to meet; omitted = a meeting with your own manager. */
    employeeId: z.uuid().optional(),
    date: dateOnlySchema,
    time,
    durationMinutes: duration.default(DEFAULT_ONE_ON_ONE_MINUTES),
    agenda: optionalText(MAX_ONE_ON_ONE_AGENDA).optional(),
    /** Every so many weeks, until somebody ends it; omitted = a single meeting. */
    repeatWeeks: z.literal(ONE_ON_ONE_INTERVALS, { error: 'invalid' }).optional(),
  })
  .strict();
export type CreateOneOnOneRequest = z.infer<typeof createOneOnOneRequestSchema>;

export const updateOneOnOneRequestSchema = z
  .object({
    date: dateOnlySchema,
    time,
    durationMinutes: duration,
    status: z.enum(ONE_ON_ONE_STATUSES),
    agenda: clearableText(MAX_ONE_ON_ONE_AGENDA),
    sharedNotes: clearableText(MAX_ONE_ON_ONE_NOTES),
    /** Your own private notes; the other person never sees them. */
    privateNotes: clearableText(MAX_ONE_ON_ONE_NOTES),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { error: 'required' })
  .refine((v) => (v.date === undefined) === (v.time === undefined), {
    path: ['time'],
    error: 'required',
  });
export type UpdateOneOnOneRequest = z.infer<typeof updateOneOnOneRequestSchema>;

/** What a new time or a cancellation applies to; `following` = this meeting and all later ones of its series. */
export const oneOnOneModeQuerySchema = z.object({
  mode: z.enum(ONE_ON_ONE_MODES, { error: 'invalid' }).default('this'),
});
export type OneOnOneModeQuery = z.infer<typeof oneOnOneModeQuerySchema>;

const actionTitle = z
  .string()
  .trim()
  .min(1, { error: 'required' })
  .max(MAX_ACTION_TITLE, { error: 'tooLong' });

export const createActionItemRequestSchema = z
  .object({
    title: actionTitle,
    /** One of the two participants; omitted = you. */
    ownerEmployeeId: z.uuid().optional(),
    dueDate: dateOnlySchema.optional(),
  })
  .strict();
export type CreateActionItemRequest = z.infer<typeof createActionItemRequestSchema>;

export const updateActionItemRequestSchema = z
  .object({
    title: actionTitle,
    ownerEmployeeId: z.uuid(),
    dueDate: dateOnlySchema.nullable(),
    done: z.boolean(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { error: 'required' });
export type UpdateActionItemRequest = z.infer<typeof updateActionItemRequestSchema>;

export const oneOnOneQuerySchema = z.object({
  status: z.enum(['upcoming', 'past', 'all']).default('upcoming'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type OneOnOneQuery = z.infer<typeof oneOnOneQuerySchema>;

/** The same window as the calendar's own events. */
export const oneOnOneCalendarQuerySchema = eventQuerySchema;
export type OneOnOneCalendarQuery = z.infer<typeof oneOnOneCalendarQuerySchema>;

// ----- responses -------------------------------------------------------------------------------

const person = z.object({ id: z.uuid(), firstName: z.string(), lastName: z.string() });
/** Every so many weeks; null for a single meeting and for the last one of a series that ended. */
const repeatWeeks = z.literal(ONE_ON_ONE_INTERVALS).nullable();

export const oneOnOneSummarySchema = z.object({
  id: z.uuid(),
  /** The other participant. */
  other: person,
  /** What the caller is in this meeting. */
  role: z.enum(['manager', 'employee']),
  date: z.string(),
  time: z.string(),
  durationMinutes: z.number().int(),
  /** A planned meeting of an earlier day counts as held (`done`). */
  status: z.enum(ONE_ON_ONE_STATUSES),
  repeatWeeks,
  openActionItems: z.number().int().min(0),
});
export type OneOnOneSummary = z.infer<typeof oneOnOneSummarySchema>;

export const actionItemSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  owner: person,
  dueDate: z.string().nullable(),
  done: z.boolean(),
  overdue: z.boolean(),
});
export type ActionItem = z.infer<typeof actionItemSchema>;

/** An action item of an earlier meeting of the same two people; it is ticked through its own meeting. */
export const earlierActionItemSchema = actionItemSchema.extend({
  meetingId: z.uuid(),
  meetingDate: z.string(),
});
export type EarlierActionItem = z.infer<typeof earlierActionItemSchema>;

export const oneOnOneDetailSchema = oneOnOneSummarySchema.extend({
  manager: person,
  employee: person,
  agenda: z.string().nullable(),
  sharedNotes: z.string().nullable(),
  /** Only the caller's own private notes. */
  privateNotes: z.string().nullable(),
  actionItems: z.array(actionItemSchema),
  /** Still open from earlier meetings, newest first, and what was ticked today; empty once this one is over. */
  fromBefore: z.array(earlierActionItemSchema),
  /** False once the meeting is cancelled. */
  canEdit: z.boolean(),
});
export type OneOnOneDetail = z.infer<typeof oneOnOneDetailSchema>;

export const oneOnOneListSchema = z.object({
  items: z.array(oneOnOneSummarySchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
});
export type OneOnOneList = z.infer<typeof oneOnOneListSchema>;

/** What the calendar shows: who, when and how often. Never the agenda, notes or action items. */
export const oneOnOneCalendarItemSchema = z.object({
  id: z.uuid(),
  other: person,
  startDate: z.string(),
  startTime: z.string(),
  endDate: z.string(),
  endTime: z.string(),
  status: z.enum(['scheduled', 'done']),
  repeatWeeks,
});
export type OneOnOneCalendarItem = z.infer<typeof oneOnOneCalendarItemSchema>;

export const oneOnOneCalendarSchema = z.object({ items: z.array(oneOnOneCalendarItemSchema) });
export type OneOnOneCalendar = z.infer<typeof oneOnOneCalendarSchema>;

export const oneOnOnePeopleSchema = z.object({
  items: z.array(person.extend({ relation: z.enum(['manager', 'report']) })),
});
export type OneOnOnePeople = z.infer<typeof oneOnOnePeopleSchema>;
