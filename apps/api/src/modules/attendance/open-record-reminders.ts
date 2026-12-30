import { OPEN_ATTENDANCE_REMINDER_HOURS } from '@intime/contracts';
import { dateOut } from '../../infrastructure/prisma/db-values.js';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

const HOUR_MS = 3_600_000;
/** Records looked at per workspace and run; what is left is picked up by the next run. */
const BATCH = 500;

export interface OpenRecordReminder {
  recipientUserId: string;
  date: string;
}

/**
 * Forgotten check-outs (docs/adr/0017-integrations.md): a record still open 12 hours after check-in is claimed once
 * through `reminded_at`, and its owner is told the day when they are active and have an account. A record whose auto
 * check-out is due is left out: it closes by itself, even if that failed in this sweep. Returns how many records were
 * claimed.
 */
export async function remindOpenRecords(
  tx: TenantTx,
  now: Date,
  notify: (reminder: OpenRecordReminder) => Promise<void>,
): Promise<number> {
  const open = await tx.attendanceRecord.findMany({
    where: {
      checkOutAt: null,
      remindedAt: null,
      checkInAt: { lte: new Date(now.getTime() - OPEN_ATTENDANCE_REMINDER_HOURS * HOUR_MS) },
      OR: [{ autoCheckoutAt: null }, { autoCheckoutAt: { gt: now } }],
    },
    select: { id: true, workDate: true, employee: { select: { userId: true, status: true } } },
    orderBy: { checkInAt: 'asc' },
    take: BATCH,
  });
  let claimed = 0;
  for (const record of open) {
    // Claim first: a second run (or a second server) finds it taken.
    const claim = await tx.attendanceRecord.updateMany({
      where: { id: record.id, remindedAt: null, checkOutAt: null },
      data: { remindedAt: now },
    });
    if (claim.count !== 1) continue;
    claimed += 1;
    if (record.employee.userId && record.employee.status === 'active') {
      await notify({ recipientUserId: record.employee.userId, date: dateOut(record.workDate) });
    }
  }
  return claimed;
}
