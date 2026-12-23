import { MAX_ATTENDANCE_MINUTES, type AttendanceStatus } from '@intime/contracts';

/**
 * Today's minutes including the open record up to `at` (the server's `minutes` counts finished records only). An open
 * record that started on an earlier day does not add to today; the open part is capped like the clock (16 h).
 */
export function liveMinutes(
  status: Pick<AttendanceStatus, 'today' | 'open' | 'minutes'>,
  at: Date,
): number {
  const { open } = status;
  if (!open || open.date !== status.today) return status.minutes;
  const elapsed = Math.floor((at.getTime() - Date.parse(open.checkInAt)) / 60_000);
  return status.minutes + Math.min(MAX_ATTENDANCE_MINUTES, Math.max(0, elapsed));
}
