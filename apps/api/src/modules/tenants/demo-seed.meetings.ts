import {
  addDays,
  isWeekend,
  oneOnOneDates,
  seriesInstant,
  type DateString,
  type OneOnOneInterval,
} from '@intime/contracts';
import { dateIn } from '../../infrastructure/prisma/db-values.js';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

interface DemoMeeting {
  /** Position in the list of pairs: an employee and their manager. */
  pair: number;
  /** Days from today; a weekend moves on to the Monday after it, or back to the Friday before it. */
  day: number;
  time: string;
  minutes: number;
  repeatWeeks?: OneOnOneInterval;
  agenda?: string;
  notes?: string;
  items?: readonly { title: string; owner: 'manager' | 'employee'; due: number; done?: boolean }[];
}

/** One that took place and left something open, a series with the same person, and a single one with somebody else. */
export const DEMO_MEETINGS: readonly DemoMeeting[] = [
  {
    pair: 0,
    day: -12,
    time: '10:00',
    minutes: 30,
    agenda: 'How the first weeks went, and what to learn next',
    notes: 'Good start with the team. A course on public speaking would help.',
    items: [
      { title: 'Send the list of courses', owner: 'manager', due: -5 },
      { title: 'Pick a course and a date', owner: 'employee', due: 6 },
      { title: 'Share the notes of the customer call', owner: 'employee', due: -8, done: true },
    ],
  },
  {
    pair: 0,
    day: 2,
    time: '10:00',
    minutes: 30,
    repeatWeeks: 2,
    agenda: 'Course, workload, holiday plans',
  },
  { pair: 1, day: 5, time: '14:00', minutes: 45, agenda: 'Goals for the next quarter' },
];

/** The working day a demo meeting takes place on: past ones move back, planned ones move on. */
export function demoMeetingDay(today: DateString, offset: number): DateString {
  let day = addDays(today, offset);
  while (isWeekend(day)) day = addDays(day, offset < 0 ? -1 : 1);
  return day;
}

/**
 * 1:1 meetings for the demo workspace (docs/adr/0052-one-on-ones-in-the-calendar.md). The administrator's own reports
 * come first, so whoever looks at the demo sees them. Two people who already have a 1:1 are left alone.
 */
export async function seedDemoMeetings(
  tx: TenantTx,
  options: {
    today: DateString;
    zone: string;
    people: readonly { id: string; managerId: string | null }[];
    admin: string | undefined;
  },
): Promise<number> {
  const { today, zone, people, admin } = options;
  const now = new Date();
  const pairs = people
    .filter((p) => people.some((m) => m.id === p.managerId))
    .map((p) => ({ employeeId: p.id, managerEmployeeId: p.managerId! }))
    .sort((a, b) => Number(b.managerEmployeeId === admin) - Number(a.managerEmployeeId === admin));
  const taken = await tx.oneOnOne.findMany({
    select: { employeeId: true, managerEmployeeId: true },
    distinct: ['employeeId', 'managerEmployeeId'],
  });
  let added = 0;
  for (const plan of DEMO_MEETINGS) {
    const pair = pairs[plan.pair];
    if (!pair) continue;
    if (
      taken.some(
        (t) => t.employeeId === pair.employeeId && t.managerEmployeeId === pair.managerEmployeeId,
      )
    ) {
      continue;
    }
    const first = demoMeetingDay(today, plan.day);
    // Made-up meetings remind nobody: the hourly sweep takes them as already announced.
    const base = { ...pair, durationMinutes: plan.minutes, remindedAt: now };
    const series = plan.repeatWeeks
      ? await tx.oneOnOneSeries.create({
          data: {
            ...pair,
            intervalWeeks: plan.repeatWeeks,
            startDate: dateIn(first),
            startTime: plan.time,
            durationMinutes: plan.minutes,
          },
          select: { id: true },
        })
      : null;
    const meeting = await tx.oneOnOne.create({
      data: {
        ...base,
        scheduledAt: seriesInstant(first, plan.time, zone),
        agenda: plan.agenda,
        sharedNotes: plan.notes,
        ...(series ? { seriesId: series.id, seriesDate: dateIn(first) } : {}),
      },
      select: { id: true },
    });
    added++;
    if (series) {
      const later = oneOnOneDates(
        { startDate: first, intervalWeeks: plan.repeatWeeks! },
        first,
        today,
      );
      await tx.oneOnOne.createMany({
        data: later.map((date) => ({
          ...base,
          scheduledAt: seriesInstant(date, plan.time, zone),
          seriesId: series.id,
          seriesDate: dateIn(date),
        })),
      });
      added += later.length;
    }
    await tx.oneOnOneActionItem.createMany({
      data: (plan.items ?? []).map((item) => ({
        oneOnOneId: meeting.id,
        ownerEmployeeId: item.owner === 'manager' ? pair.managerEmployeeId : pair.employeeId,
        title: item.title,
        dueDate: dateIn(addDays(today, item.due)),
        doneAt: item.done ? seriesInstant(addDays(today, item.due), '10:00', zone) : null,
      })),
    });
  }
  return added;
}
