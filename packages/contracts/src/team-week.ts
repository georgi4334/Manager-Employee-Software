import { z } from 'zod';
import { ATTENDANCE_MODES } from './attendance.js';
import { addDays, type DateString } from './dates.js';
import { dateOnlySchema } from './employees.js';
import { isWeekStart, weekStartOf } from './time.js';

/** Who is in, who is away (docs/adr/0056-who-is-in.md): where people plan to work, one week at a time. */

/** The places of a check-in (ADR 0009). */
export const WORK_PLACES = ATTENDANCE_MODES;
export type WorkPlace = (typeof WORK_PLACES)[number];

/** `away` is one word for every reason; the server never says more than that. */
export const TEAM_DAY_STATES = [...WORK_PLACES, 'away', 'unset'] as const;
export type TeamDayState = (typeof TEAM_DAY_STATES)[number];

/** How many weeks after this one can be planned and seen. Nobody can look back. */
export const TEAM_WEEKS_AHEAD = 4;
export const TEAM_WEEK_PAGE = { default: 20, max: 50 } as const;

/** The first and the last day that can be planned or seen. */
export function teamWeekRange(today: DateString): { from: DateString; to: DateString } {
  const from = weekStartOf(today);
  return { from, to: addDays(from, TEAM_WEEKS_AHEAD * 7 + 6) };
}

/** How much of a day something takes. */
export type DayPart = 'none' | 'half' | 'full';

export interface PlannedDayInput {
  /** Has working hours on that day, and is employed. */
  works: boolean;
  leave: DayPart;
  holiday: DayPart;
  /** The place of that date only, if it was changed. */
  changed: WorkPlace | null;
  usual: WorkPlace | null;
}

export interface PlannedDay {
  state: TeamDayState;
  /** Away for half of the day. */
  half: boolean;
}

/** What others see of a day: the place, or that the person is away, and never why. */
export function plannedDay(input: PlannedDayInput): PlannedDay {
  const { works, leave, holiday } = input;
  const halves = (leave === 'half' ? 1 : 0) + (holiday === 'half' ? 1 : 0);
  if (!works || leave === 'full' || holiday === 'full' || halves === 2) {
    return { state: 'away', half: false };
  }
  return { state: input.changed ?? input.usual ?? 'unset', half: halves === 1 };
}

const place = z.enum(WORK_PLACES);

export const usualWeekRequestSchema = z
  .object({
    /** Seven places, Monday first; null = not set. */
    places: z.array(place.nullable()).length(7),
  })
  .strict();
export type UsualWeekRequest = z.infer<typeof usualWeekRequestSchema>;

/** `null` = as in the usual week. */
export const plannedDayRequestSchema = z.object({ place: place.nullable() }).strict();
export type PlannedDayRequest = z.infer<typeof plannedDayRequestSchema>;

export const teamWeekQuerySchema = z
  .object({
    /** A Monday; this week without it. */
    from: dateOnlySchema.refine(isWeekStart, { error: 'not_monday' }).optional(),
    skip: z.coerce.number().int().min(0).max(10_000).default(0),
    take: z.coerce.number().int().min(1).max(TEAM_WEEK_PAGE.max).default(TEAM_WEEK_PAGE.default),
  })
  .strict();
export type TeamWeekQuery = z.infer<typeof teamWeekQuerySchema>;

const dayStateSchema = z.object({
  date: z.string(),
  state: z.enum(TEAM_DAY_STATES),
  half: z.boolean(),
});

export const teamWeekPersonSchema = z.object({
  employee: z.object({ id: z.uuid(), firstName: z.string(), lastName: z.string() }),
  days: z.array(dayStateSchema),
});
export type TeamWeekPerson = z.infer<typeof teamWeekPersonSchema>;

const countsSchema = z.object({
  office: z.number().int(),
  remote: z.number().int(),
  field: z.number().int(),
  away: z.number().int(),
  unset: z.number().int(),
});

export const teamWeekSchema = z.object({
  /** The Monday of the week. */
  from: z.string(),
  today: z.string(),
  /** Monday to Friday; a weekend day only when somebody here works then. */
  days: z.array(z.string()),
  /** Null without an active employee record. */
  me: z
    .object({
      days: z.array(dayStateSchema.extend({ changed: z.boolean() })),
      usual: z.array(place.nullable()).length(7),
      /** The weekdays with working hours, Monday first. */
      works: z.array(z.boolean()).length(7),
      canPlan: z.boolean(),
    })
    .nullable(),
  items: z.array(teamWeekPersonSchema),
  total: z.number().int(),
  skip: z.number().int(),
  take: z.number().int(),
  /** Per day over everybody in `total`, without the caller. */
  counts: z.array(countsSchema.extend({ date: z.string() })),
});
export type TeamWeek = z.infer<typeof teamWeekSchema>;
export type TeamDayCounts = TeamWeek['counts'][number];

/** How many people are where on one day. */
export function countDay(date: DateString, states: readonly TeamDayState[]): TeamDayCounts {
  const counts: TeamDayCounts = { date, office: 0, remote: 0, field: 0, away: 0, unset: 0 };
  for (const state of states) counts[state] += 1;
  return counts;
}
