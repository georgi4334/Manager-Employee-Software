import { oneOnOneReminderDue, utcToZoned } from '@intime/contracts';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

/** Meetings looked at per workspace and run; what is left is picked up by the next run. */
const BATCH = 500;
/** A Monday is reminded on Friday: three days, and an hour more when the clocks change. */
const LOOKAHEAD_MS = 4 * 86_400_000;

export interface MeetingReminder {
  recipientUserId: string;
  meetingId: string;
  date: string;
}

/**
 * Reminds both people of a planned 1:1 the day before, on Friday for a weekend or a Monday
 * (docs/adr/0052-one-on-ones-in-the-calendar.md). Each meeting is claimed once through `reminded_at`; only active people
 * with an account are told. Returns how many meetings were claimed.
 */
export async function remindMeetings(
  tx: TenantTx,
  zone: string,
  now: Date,
  queue: (reminder: MeetingReminder) => Promise<void>,
): Promise<number> {
  const person = { select: { userId: true, status: true } } as const;
  const meetings = await tx.oneOnOne.findMany({
    where: {
      status: 'scheduled',
      remindedAt: null,
      scheduledAt: { gt: now, lte: new Date(now.getTime() + LOOKAHEAD_MS) },
    },
    select: { id: true, scheduledAt: true, manager: person, employee: person },
    orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
    take: BATCH,
  });

  let claimedMeetings = 0;
  for (const meeting of meetings) {
    const local = utcToZoned(meeting.scheduledAt, zone);
    if (!oneOnOneReminderDue({ ...local, startsAt: meeting.scheduledAt }, zone, now)) continue;
    // Claim first: a second run (or a second server) finds it taken.
    const claimed = await tx.oneOnOne.updateMany({
      where: {
        id: meeting.id,
        remindedAt: null,
        status: 'scheduled',
        scheduledAt: meeting.scheduledAt,
      },
      data: { remindedAt: now },
    });
    if (claimed.count !== 1) continue;
    claimedMeetings += 1;
    for (const { userId, status } of [meeting.manager, meeting.employee]) {
      if (userId && status === 'active') {
        await queue({ recipientUserId: userId, meetingId: meeting.id, date: local.date });
      }
    }
  }
  return claimedMeetings;
}
