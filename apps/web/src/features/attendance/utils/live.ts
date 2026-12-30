import { MAX_ATTENDANCE_MINUTES, type AttendanceStatus } from '@intime/contracts';

/**
 * Today's minutes including the open record up to `at` (the server's `minutes` counts finished records only). An open
 * record that started on an earlier day does not add to today; the open part is capped like the clock (16 h) and
 * at a set auto check-out.
 */
export function liveMinutes(
  status: Pick<AttendanceStatus, 'today' | 'open' | 'minutes' | 'autoCheckout'>,
  at: Date,
): number {
  const { open } = status;
  if (!open || open.date !== status.today) return status.minutes;
  // a record set to check out by itself stops there, even before the next read shows it closed
  const auto = status.autoCheckout ? Date.parse(status.autoCheckout.at) : Infinity;
  const until = Math.min(at.getTime(), auto);
  const elapsed = Math.floor((until - Date.parse(open.checkInAt)) / 60_000);
  return status.minutes + Math.min(MAX_ATTENDANCE_MINUTES, Math.max(0, elapsed));
}

export interface TargetReach {
  /** The instant the day's total reaches the target if the open record keeps running. */
  at: Date;
  /** The same moment on the workspace clock, `HH:MM` (the open record's start time plus what is left). */
  time: string;
}

/**
 * When today's total reaches `target` minutes with the open record still running, or `null` when there is nothing to
 * wait for: no open record today, a day without a target (weekend), already reached by `now`, or not before midnight.
 */
export function targetReachedAt(
  status: Pick<AttendanceStatus, 'today' | 'open' | 'minutes'>,
  target: number,
  now: Date,
): TargetReach | null {
  const { open } = status;
  if (!open || open.date !== status.today || target <= 0) return null;
  const left = target - status.minutes;
  if (left <= 0 || left > MAX_ATTENDANCE_MINUTES) return null;
  const at = new Date(Date.parse(open.checkInAt) + left * 60_000);
  if (at.getTime() <= now.getTime()) return null;
  const [hours = 0, mins = 0] = open.startTime.split(':').map(Number);
  const clock = hours * 60 + mins + left;
  if (clock >= 24 * 60) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return { at, time: `${pad(Math.floor(clock / 60))}:${pad(clock % 60)}` };
}
