import { LEAVE_TEAM_MIN, type LeavePreview } from '@intime/contracts';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

// Who else is away (docs/adr/0051-fewer-clicks.md). The team of a person is everybody active with the same manager.

interface Teamed {
  id: string;
  managerId: string | null;
}

/** Nobody without a manager: there is no team to speak of. */
export async function teammateIds(tx: TenantTx, employee: Teamed): Promise<string[]> {
  if (!employee.managerId) return [];
  const rows = await tx.employee.findMany({
    where: { managerId: employee.managerId, status: 'active', id: { not: employee.id } },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

/**
 * For the person asking: how many teammates have approved leave on one of the days. A number, never who, so a team too
 * small to hide anybody gets no answer: asking day by day would read out a colleague's leave.
 */
export async function teamAway(
  tx: TenantTx,
  employee: Teamed,
  days: Date[],
): Promise<LeavePreview['team']> {
  const teammates = await teammateIds(tx, employee);
  if (teammates.length < LEAVE_TEAM_MIN) return null;
  const away = await tx.leaveRequest.findMany({
    where: {
      employeeId: { in: teammates },
      status: 'approved',
      daysList: { some: { day: { in: days } } },
    },
    distinct: ['employeeId'],
    select: { employeeId: true },
  });
  return { size: teammates.length, away: away.length };
}

/** For the person who approves: the leave of these people on one of the days, approved or still waiting. */
export function leaveOnDays(tx: TenantTx, employeeIds: string[], days: Date[]) {
  return tx.leaveRequest.findMany({
    where: {
      employeeId: { in: employeeIds },
      status: { in: ['approved', 'pending'] },
      daysList: { some: { day: { in: days } } },
    },
    select: {
      employeeId: true,
      startDate: true,
      endDate: true,
      status: true,
      employee: { select: { firstName: true, lastName: true } },
    },
    orderBy: [{ startDate: 'asc' }, { employee: { firstName: 'asc' } }, { id: 'asc' }],
  });
}
