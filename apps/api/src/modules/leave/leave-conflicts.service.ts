import { Injectable } from '@nestjs/common';
import { taskKey, type LeaveConflicts } from '@intime/contracts';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import { AuthorizationService } from '../../common/auth/authorization.service.js';
import { TenantDb } from '../../infrastructure/tenancy/tenant-db.service.js';
import { ProjectAccess } from '../projects/project-access.service.js';
import { leaveOnDays, teammateIds } from './leave-team.js';
import { dateOut, notFound } from './leave.shared.js';

/** What a leave request collides with: teammates who are away, projects, milestones and tasks (ADR 0017, ADR 0051). */
@Injectable()
export class LeaveConflictsService {
  constructor(
    private readonly db: TenantDb,
    private readonly authz: AuthorizationService,
    private readonly access: ProjectAccess,
  ) {}

  conflicts(actor: RequestAuth, requestId: string): Promise<LeaveConflicts> {
    return this.db.tx(async (tx) => {
      const request = await tx.leaveRequest.findUnique({
        where: { id: requestId },
        select: {
          employeeId: true,
          startDate: true,
          endDate: true,
          employee: { select: { id: true, managerId: true } },
          daysList: { select: { day: true } },
        },
      });
      if (
        !request ||
        !(await this.authz.can(actor, 'leave.approve', { ownerEmployeeId: request.employeeId }))
      ) {
        throw notFound('Leave request');
      }
      const { employeeId, startDate, endDate } = request;
      // Everything is limited to what the caller may see anyway: people through leave.view, projects and tasks
      // through their own permissions.
      const teammates = await this.authz.allowedEmployees(
        actor,
        'leave.view',
        await teammateIds(tx, request.employee),
      );
      const away = await leaveOnDays(
        tx,
        [...teammates],
        request.daysList.map((d) => d.day),
      );
      const projectScope = await this.access.visibleWhere(tx, actor, 'project.view');
      const taskScope = await this.access.visibleWhere(tx, actor, 'task.view');

      const assignments = await tx.projectAssignment.findMany({
        where: {
          employeeId,
          fromDate: { lte: endDate },
          OR: [{ toDate: null }, { toDate: { gte: startDate } }],
          project: { AND: [projectScope, { status: { not: 'done' } }] },
        },
        select: {
          allocationPct: true,
          fromDate: true,
          toDate: true,
          project: { select: { id: true, code: true, name: true } },
        },
        orderBy: [{ project: { code: 'asc' } }, { fromDate: 'asc' }],
      });
      const projectIds = [...new Set(assignments.map((a) => a.project.id))];

      const milestones = await tx.milestone.findMany({
        where: {
          projectId: { in: projectIds },
          status: { not: 'done' },
          dueDate: { gte: startDate, lte: endDate },
        },
        select: {
          id: true,
          title: true,
          dueDate: true,
          project: { select: { id: true, code: true } },
        },
        orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
      });
      const tasks = await tx.task.findMany({
        where: {
          assigneeEmployeeId: employeeId,
          status: { not: 'done' },
          dueDate: { gte: startDate, lte: endDate },
          project: taskScope,
        },
        select: {
          id: true,
          number: true,
          dueDate: true,
          project: { select: { id: true, code: true } },
        },
        orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
      });

      return {
        away: away.map((row) => ({
          employeeId: row.employeeId,
          firstName: row.employee.firstName,
          lastName: row.employee.lastName,
          startDate: dateOut(row.startDate),
          endDate: dateOut(row.endDate),
          status: row.status === 'approved' ? 'approved' : 'pending',
        })),
        assignments: assignments.map((a) => ({
          projectId: a.project.id,
          code: a.project.code,
          name: a.project.name,
          allocationPct: a.allocationPct,
          fromDate: dateOut(a.fromDate),
          toDate: a.toDate ? dateOut(a.toDate) : null,
        })),
        milestones: milestones.map((m) => ({
          id: m.id,
          projectId: m.project.id,
          code: m.project.code,
          title: m.title,
          dueDate: dateOut(m.dueDate),
        })),
        tasks: tasks.map((t) => ({
          id: t.id,
          projectId: t.project.id,
          key: taskKey(t.project.code, t.number),
          dueDate: dateOut(t.dueDate!),
        })),
      };
    });
  }
}
