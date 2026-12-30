import {
  LEAVE_COLORS,
  MAX_ADJUSTMENT_DAYS,
  type AdjustBalanceRequest,
  type CreateHolidayRequest,
  type CreateLeaveRequest,
  type CreateLeaveTypeRequest,
  type PreviewLeaveRequest,
} from '@intime/contracts';
import { z } from 'zod';

/** Messages are keys of `errors:validation`; rules mirror @intime/contracts (see forms.test.ts). */
const date = z
  .string()
  .min(1, { error: 'required', abort: true })
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'invalidDate' });
const name = z.string().trim().min(1, { error: 'required' }).max(100, { error: 'tooLong' });
/** "2.5" or "2,5": phone keyboards offer the separator of the person's language. */
const toDays = (value: string) => Number(value.trim().replace(',', '.'));
const halfDays = z
  .string()
  .trim()
  .min(1, { error: 'required' })
  .refine((v) => Number.isInteger(toDays(v) * 2), {
    error: 'invalidDays',
  });
const country = z
  .string()
  .trim()
  .refine((v) => v === '' || /^[A-Za-z]{2}$/.test(v), { error: 'invalidCountry' });

export const requestFormSchema = z
  .object({
    leaveTypeId: z.string().min(1, { error: 'required' }),
    startDate: date,
    endDate: date,
    halfDayStart: z.boolean(),
    halfDayEnd: z.boolean(),
    reason: z.string().trim().max(300, { error: 'tooLong' }),
  })
  .superRefine((value, ctx) => {
    if (value.startDate && value.endDate && value.endDate < value.startDate) {
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'end_before_start' });
    }
    if (
      value.startDate &&
      value.startDate === value.endDate &&
      value.halfDayStart &&
      value.halfDayEnd
    ) {
      ctx.addIssue({ code: 'custom', path: ['halfDayEnd'], message: 'half_day_conflict' });
    }
  });
export type RequestFormValues = z.input<typeof requestFormSchema>;

export const toRequest = (v: RequestFormValues, isSick: boolean): CreateLeaveRequest => ({
  leaveTypeId: v.leaveTypeId,
  startDate: v.startDate,
  endDate: v.endDate,
  halfDayStart: v.halfDayStart,
  halfDayEnd: v.halfDayEnd,
  // Sick leave never sends a reason (the server drops it anyway).
  reason: isSick || v.reason.trim() === '' ? undefined : v.reason.trim(),
});

export const toPreview = (v: RequestFormValues): PreviewLeaveRequest => ({
  leaveTypeId: v.leaveTypeId,
  startDate: v.startDate,
  endDate: v.endDate,
  halfDayStart: v.halfDayStart,
  halfDayEnd: v.halfDayEnd,
});

export const decisionFormSchema = z.object({
  comment: z.string().trim().max(300, { error: 'tooLong' }),
});
export type DecisionFormValues = z.input<typeof decisionFormSchema>;

const typeFields = z.object({
  name,
  tracksBalance: z.boolean(),
  requiresApproval: z.boolean(),
  isSick: z.boolean(),
  color: z.enum(LEAVE_COLORS),
  isActive: z.boolean(),
  allowanceDays: z.string(),
  carryOverMaxDays: z.string(),
});
export type TypeFormValues = z.input<typeof typeFields>;

/** The day fields count only with a yearly allowance; without one they are hidden and not sent. */
export const typeFormSchema = z.discriminatedUnion('tracksBalance', [
  typeFields.extend({
    tracksBalance: z.literal(true),
    allowanceDays: halfDays,
    carryOverMaxDays: halfDays,
  }),
  typeFields.extend({ tracksBalance: z.literal(false) }),
]);

export const toTypeRequest = (v: TypeFormValues): CreateLeaveTypeRequest => ({
  name: v.name.trim(),
  tracksBalance: v.tracksBalance,
  requiresApproval: v.requiresApproval,
  isSick: v.isSick,
  color: v.color,
  ...(v.tracksBalance
    ? { allowanceDays: toDays(v.allowanceDays), carryOverMaxDays: toDays(v.carryOverMaxDays) }
    : {}),
});

export const holidayFormSchema = z.object({ date, name, country, halfDay: z.boolean() });
export type HolidayFormValues = z.input<typeof holidayFormSchema>;

export const toHolidayRequest = (v: HolidayFormValues): CreateHolidayRequest => ({
  date: v.date,
  name: v.name.trim(),
  country: v.country.trim() === '' ? null : v.country.trim().toUpperCase(),
  halfDay: v.halfDay,
});

export const settingsFormSchema = z.object({
  hideSickTypeFromTeam: z.boolean(),
  defaultCountry: country,
});
export type SettingsFormValues = z.input<typeof settingsFormSchema>;

export const adjustFormSchema = z.object({
  employeeId: z.string().min(1, { error: 'required' }),
  year: z.number().int().min(2000).max(2100),
  direction: z.enum(['add', 'remove']),
  days: halfDays.refine((v) => toDays(v) > 0 && toDays(v) <= MAX_ADJUSTMENT_DAYS, {
    error: 'adjustDays',
  }),
});
export type AdjustFormValues = z.input<typeof adjustFormSchema>;

export const toAdjustRequest = (
  v: AdjustFormValues,
  leaveTypeId: string,
): AdjustBalanceRequest => ({
  employeeId: v.employeeId,
  leaveTypeId,
  year: v.year,
  delta: v.direction === 'remove' ? -toDays(v.days) : toDays(v.days),
});
