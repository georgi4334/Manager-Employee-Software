import { attendanceTarget, autoCheckoutAt, minutesBetween } from '@intime/contracts';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

/** Due records closed per call; the next read or sweep takes the rest. */
const SETTLE_BATCH = 500;

const dateIn = (value: string): Date => new Date(`${value}T00:00:00Z`);
const dateOut = (date: Date): string => date.toISOString().slice(0, 10);

/**
 * Closes open records whose auto check-out moment has passed **at that moment**, not when this runs (ADR 0009), so the
 * hours are exact however late a read or the hourly sweep comes. Runs inside the tenant transaction (RLS applies);
 * the conditional update makes a concurrent check-out or second run harmless.
 */
export async function settleAutoCheckouts(
  tx: TenantTx,
  now = new Date(),
  employeeId?: string,
): Promise<number> {
  const due = await tx.attendanceRecord.findMany({
    where: {
      checkOutAt: null,
      autoCheckoutAt: { lte: now },
      ...(employeeId ? { employeeId } : {}),
    },
    select: { id: true, autoCheckoutAt: true },
    orderBy: { autoCheckoutAt: 'asc' },
    take: SETTLE_BATCH,
  });
  let closed = 0;
  for (const record of due) {
    const done = await tx.attendanceRecord.updateMany({
      where: { id: record.id, checkOutAt: null },
      data: { checkOutAt: record.autoCheckoutAt },
    });
    closed += done.count;
  }
  return closed;
}

/**
 * The moment an open record makes its day reach the target, counting the day's finished records; `null` on a day
 * off or once reached (`autoCheckoutAt` in contracts).
 */
export async function autoMomentFor(
  tx: TenantTx,
  open: { id: string; employeeId: string; workDate: Date; checkInAt: Date },
): Promise<Date | null> {
  const date = dateOut(open.workDate);
  const finished = await tx.attendanceRecord.findMany({
    where: {
      employeeId: open.employeeId,
      workDate: dateIn(date),
      checkOutAt: { not: null },
      id: { not: open.id },
    },
    select: { checkInAt: true, checkOutAt: true },
  });
  const minutes = finished.reduce(
    (total, r) => total + minutesBetween(r.checkInAt, r.checkOutAt as Date),
    0,
  );
  return autoCheckoutAt(open.checkInAt, minutes, attendanceTarget(date));
}

/**
 * Keeps a set auto check-out in step after records of the person were typed in, changed or deleted: the moment moves
 * with the day's total, and is dropped when the target is already reached.
 */
export async function realignAutoCheckout(tx: TenantTx, employeeId: string): Promise<void> {
  const open = await tx.attendanceRecord.findFirst({
    where: { employeeId, checkOutAt: null, autoCheckoutAt: { not: null } },
    select: { id: true, employeeId: true, workDate: true, checkInAt: true, autoCheckoutAt: true },
  });
  if (!open) return;
  const at = await autoMomentFor(tx, open);
  if (at?.getTime() === open.autoCheckoutAt?.getTime()) return;
  await tx.attendanceRecord.updateMany({
    where: { id: open.id, checkOutAt: null },
    data: { autoCheckoutAt: at },
  });
}
