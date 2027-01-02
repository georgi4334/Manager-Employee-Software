import { addDays, weekStartOf } from '@intime/contracts';
import { dateIn } from '../../infrastructure/prisma/db-values.js';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

/** Usual weeks, Monday first; handed out by turns. The last person has none, so "Not set" shows too. */
const WEEKS = [
  ['office', 'office', 'office', 'remote', 'remote', 'none', 'none'],
  ['remote', 'office', 'office', 'office', 'remote', 'none', 'none'],
  ['office', 'office', 'remote', 'office', 'office', 'none', 'none'],
  ['remote', 'remote', 'office', 'remote', 'remote', 'none', 'none'],
  ['field', 'office', 'field', 'office', 'remote', 'none', 'none'],
];

/**
 * "Who is in" for the demo workspace (docs/adr/0056-who-is-in.md): switches it on and fills in usual weeks and a few
 * changed days. Nothing when somebody planned already, so a switch turned off by hand stays off.
 */
export async function seedDemoTeamWeek(
  tx: TenantTx,
  options: { tenantId: string; people: readonly { id: string }[]; today: string },
): Promise<number> {
  const { tenantId, people, today } = options;
  if ((await tx.usualWeek.count()) > 0 || people.length === 0) return 0;
  const planned = people.length > 1 ? people.slice(0, -1) : people;
  const { count } = await tx.usualWeek.createMany({
    data: planned.map((person, i) => ({
      employeeId: person.id,
      places: WEEKS[i % WEEKS.length]!,
    })),
  });
  const monday = weekStartOf(today);
  await tx.plannedDay.createMany({
    data: planned.slice(0, 4).map((person, i) => ({
      employeeId: person.id,
      day: dateIn(addDays(monday, i + (i % 2) * 7)),
      place: i % 2 ? 'field' : 'remote',
    })),
    skipDuplicates: true,
  });
  await tx.tenant.update({ where: { id: tenantId }, data: { teamWeekEnabled: true } });
  return count;
}
