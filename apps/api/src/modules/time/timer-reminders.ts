import { RUNNING_TIMER_REMINDER_HOURS } from '@intime/contracts';
import { dateOut } from '../../infrastructure/prisma/db-values.js';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

const HOUR_MS = 3_600_000;
/** Timers looked at per workspace and run; what is left is picked up by the next run. */
const BATCH = 500;

export interface TimerReminder {
  recipientUserId: string;
  date: string;
}

/**
 * Timers left running (docs/adr/0017-integrations.md): a timer still running 10 hours after it started is claimed once
 * through `reminded_at`, and its owner is told the day when they are active and have an account. Returns how many
 * timers were claimed.
 */
export async function remindRunningTimers(
  tx: TenantTx,
  now: Date,
  notify: (reminder: TimerReminder) => Promise<void>,
): Promise<number> {
  const running = await tx.timeEntry.findMany({
    where: {
      source: 'timer',
      endedAt: null,
      remindedAt: null,
      startedAt: { lte: new Date(now.getTime() - RUNNING_TIMER_REMINDER_HOURS * HOUR_MS) },
    },
    select: { id: true, workDate: true, employee: { select: { userId: true, status: true } } },
    orderBy: { startedAt: 'asc' },
    take: BATCH,
  });
  let claimed = 0;
  for (const entry of running) {
    // Claim first: a second run (or a second server) finds it taken.
    const claim = await tx.timeEntry.updateMany({
      where: { id: entry.id, remindedAt: null, endedAt: null },
      data: { remindedAt: now },
    });
    if (claim.count !== 1) continue;
    claimed += 1;
    if (entry.employee.userId && entry.employee.status === 'active') {
      await notify({ recipientUserId: entry.employee.userId, date: dateOut(entry.workDate) });
    }
  }
  return claimed;
}
