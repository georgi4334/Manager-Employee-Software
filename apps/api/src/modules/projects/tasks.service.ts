import { Injectable } from '@nestjs/common';
import {
  isOverdue,
  taskKey,
  type CreateTaskRequest,
  type Task,
  type TaskList,
  type TaskQuery,
  type TaskStatus,
  type UpdateTaskRequest,
} from '@intime/contracts';
import type { Prisma } from '../../generated/prisma/client.js';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import { TenantContext, type TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../../infrastructure/tenancy/tenant-db.service.js';
import { AuditService } from '../audit/audit.service.js';
import { OutboxService } from '../notifications/outbox.service.js';
import { ProjectAccess } from './project-access.service.js';
import { workspaceToday } from '../../infrastructure/tenancy/workspace-today.js';
import { dateIn, dateOut, escapeLike } from '../../infrastructure/prisma/db-values.js';
import { forbidden, guardReferenced, invalid, notFound } from '../../common/errors/app-errors.js';
import { ProjectsService } from './projects.service.js';
import { TaskAccess } from './task-access.service.js';
import { recordMove } from './task-moves.js';

const SELECT = {
  id: true,
  number: true,
  projectId: true,
  milestoneId: true,
  title: true,
  description: true,
  type: true,
  status: true,
  priority: true,
  assigneeEmployeeId: true,
  estimateHours: true,
  dueDate: true,
  doneOn: true,
  project: { select: { id: true, code: true, name: true, leadEmployeeId: true } },
  milestone: { select: { id: true, title: true } },
  assignee: { select: { id: true, firstName: true, lastName: true, userId: true } },
} satisfies Prisma.TaskSelect;
type Row = Prisma.TaskGetPayload<{ select: typeof SELECT }>;

const KEY = /^(.+)-(\d+)$/;

/** Lean tasks (docs/adr/0014-tasks.md): leads manage them, the assignee moves their own along. */
@Injectable()
export class TasksService {
  constructor(
    private readonly db: TenantDb,
    private readonly context: TenantContext,
    private readonly access: ProjectAccess,
    private readonly tasks: TaskAccess,
    private readonly projects: ProjectsService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  list(actor: RequestAuth, query: TaskQuery): Promise<TaskList> {
    return this.db.tx(async (tx) => {
      const visible = await this.tasks.visibleWhere(tx, actor);
      const me = await this.access.ownEmployeeId(tx, actor);
      const words = (query.q ?? '').split(/\s+/).filter(Boolean).slice(0, 5);
      const where: Prisma.TaskWhereInput = {
        AND: [
          visible,
          query.projectId ? { projectId: query.projectId } : {},
          query.status === 'all'
            ? {}
            : query.status === 'open'
              ? { status: { not: 'done' } }
              : { status: query.status },
          query.type === 'all' ? {} : { type: query.type },
          query.assignee === 'none'
            ? { assigneeEmployeeId: null }
            : query.assignee === 'me'
              ? { assigneeEmployeeId: me ?? '00000000-0000-0000-0000-000000000000' }
              : query.assignee
                ? { assigneeEmployeeId: query.assignee }
                : {},
          ...words.map((word) => {
            const reference = KEY.exec(word);
            return {
              OR: [
                { title: { contains: escapeLike(word), mode: 'insensitive' as const } },
                ...(reference
                  ? [
                      {
                        number: Number(reference[2]),
                        project: { code: { equals: reference[1]!, mode: 'insensitive' as const } },
                      },
                    ]
                  : []),
              ],
            };
          }),
        ],
      };
      const [rows, total] = await Promise.all([
        tx.task.findMany({
          where,
          select: SELECT,
          orderBy: [{ project: { code: 'asc' } }, { number: 'desc' }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
        tx.task.count({ where }),
      ]);
      const items = await this.present(tx, actor, rows, me);
      return { items, total, page: query.page, pageSize: query.pageSize };
    });
  }

  get(actor: RequestAuth, id: string): Promise<Task> {
    return this.db.tx(async (tx) => {
      const row = await this.findVisible(tx, actor, id);
      return (await this.present(tx, actor, [row]))[0]!;
    });
  }

  create(actor: RequestAuth, projectId: string, body: CreateTaskRequest): Promise<Task> {
    return this.db.tx(async (tx) => {
      const project = await this.projects.findVisible(tx, actor, projectId);
      if (!(await this.tasks.mayEdit(actor, project.leadEmployeeId))) {
        throw forbidden('Only the project lead, HR or an administrator can create tasks');
      }
      const assignee = await this.checkAssignee(
        tx,
        projectId,
        project.leadEmployeeId,
        body.assigneeEmployeeId,
      );
      if (body.milestoneId) await this.checkMilestone(tx, projectId, body.milestoneId);

      // The project row lock serialises the numbering of simultaneous requests.
      const { taskSeq } = await tx.project.update({
        where: { id: projectId },
        data: { taskSeq: { increment: 1 } },
        select: { taskSeq: true },
      });
      const today = await workspaceToday(tx, this.context);
      const created = await tx.task.create({
        data: {
          projectId,
          number: taskSeq,
          milestoneId: body.milestoneId ?? null,
          title: body.title,
          description: body.description ?? null,
          type: body.type,
          status: body.status,
          priority: body.priority,
          assigneeEmployeeId: assignee?.id ?? null,
          estimateHours: body.estimateHours ?? null,
          dueDate: body.dueDate ? dateIn(body.dueDate) : null,
          doneOn: body.status === 'done' ? dateIn(today) : null,
        },
        select: { id: true },
      });
      await this.audit.record(tx, {
        actorUserId: actor.userId,
        action: 'task.created',
        entity: 'task',
        entityId: created.id,
        after: { projectId },
      });
      if (assignee) {
        await this.notify(tx, actor, assignee, {
          projectId,
          taskId: created.id,
          taskKey: taskKey(project.code, taskSeq),
        });
      }
      return (await this.present(tx, actor, [await this.find(tx, created.id)]))[0]!;
    });
  }

  update(actor: RequestAuth, id: string, body: UpdateTaskRequest): Promise<Task> {
    return this.db.tx(async (tx) => {
      const row = await this.findVisible(tx, actor, id);
      const me = await this.access.ownEmployeeId(tx, actor);
      const canEdit = await this.tasks.mayEdit(actor, row.project.leadEmployeeId);
      const onlyStatus = Object.keys(body).length === 1 && body.status !== undefined;
      if (!canEdit && !(onlyStatus && this.mayMove(actor, row, me))) {
        throw forbidden('Not allowed to change this task');
      }

      let assignee: { id: string; userId: string | null } | null | undefined;
      if (
        body.assigneeEmployeeId !== undefined &&
        body.assigneeEmployeeId !== row.assigneeEmployeeId
      ) {
        assignee = await this.checkAssignee(
          tx,
          row.projectId,
          row.project.leadEmployeeId,
          body.assigneeEmployeeId ?? undefined,
        );
      }
      if (body.milestoneId && body.milestoneId !== row.milestoneId) {
        await this.checkMilestone(tx, row.projectId, body.milestoneId);
      }
      const today = await workspaceToday(tx, this.context);
      // The row lock keeps simultaneous moves apart, so each starts where the one before ended (ADR 0053).
      const from = body.status === undefined ? undefined : await this.lockStatus(tx, id);
      const moved = body.status !== undefined && body.status !== from;
      await tx.task.update({
        where: { id },
        data: {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(body.type !== undefined ? { type: body.type } : {}),
          ...(body.priority !== undefined ? { priority: body.priority } : {}),
          ...(body.milestoneId !== undefined ? { milestoneId: body.milestoneId } : {}),
          ...(body.assigneeEmployeeId !== undefined
            ? { assigneeEmployeeId: body.assigneeEmployeeId }
            : {}),
          ...(body.estimateHours !== undefined ? { estimateHours: body.estimateHours } : {}),
          ...(body.dueDate !== undefined
            ? { dueDate: body.dueDate ? dateIn(body.dueDate) : null }
            : {}),
          ...(moved
            ? { status: body.status, doneOn: body.status === 'done' ? dateIn(today) : null }
            : {}),
        },
      });
      if (moved) {
        await recordMove(tx, id, {
          authorEmployeeId: me,
          from: from!,
          to: body.status!,
          at: new Date(),
        });
      }
      await this.audit.record(tx, {
        actorUserId: actor.userId,
        action: 'task.updated',
        entity: 'task',
        entityId: id,
        after: { fields: Object.keys(body).sort() },
      });
      if (assignee) {
        await this.notify(tx, actor, assignee, {
          projectId: row.projectId,
          taskId: id,
          taskKey: taskKey(row.project.code, row.number),
        });
      }
      return (await this.present(tx, actor, [await this.find(tx, id)], me))[0]!;
    });
  }

  remove(actor: RequestAuth, id: string): Promise<void> {
    return this.db.tx(async (tx) => {
      const row = await this.findVisible(tx, actor, id);
      if (!(await this.tasks.mayEdit(actor, row.project.leadEmployeeId))) {
        throw forbidden('Only the project lead, HR or an administrator can delete tasks');
      }
      // only time entries point to a task; logged hours are kept, so the task stays with them
      await guardReferenced(
        () => tx.task.delete({ where: { id } }),
        'time_logged',
        'Time has been logged on this task',
      );
      await this.audit.record(tx, {
        actorUserId: actor.userId,
        action: 'task.deleted',
        entity: 'task',
        entityId: id,
        after: { projectId: row.projectId },
      });
    });
  }

  // ----- rules ---------------------------------------------------------------------------------

  /** The assignee moves their own task along (status only). */
  private mayMove(actor: RequestAuth, row: Row, me: string | null): boolean {
    return (
      Boolean(actor.permissions['task.manage']) && me !== null && row.assigneeEmployeeId === me
    );
  }

  /** An active employee staffed on the project (any period) or its lead. */
  private async checkAssignee(
    tx: TenantTx,
    projectId: string,
    leadEmployeeId: string | null,
    employeeId: string | undefined,
  ): Promise<{ id: string; userId: string | null } | null> {
    if (!employeeId) return null;
    const employee = await tx.employee.findFirst({
      where: { id: employeeId, status: 'active' },
      select: { id: true, userId: true },
    });
    if (!employee) {
      throw invalid(
        'assigneeEmployeeId',
        'unknown_employee',
        'This person does not exist or is not active',
      );
    }
    if (employee.id !== leadEmployeeId) {
      const staffed = await tx.projectAssignment.findFirst({
        where: { projectId, employeeId },
        select: { id: true },
      });
      if (!staffed) {
        throw invalid(
          'assigneeEmployeeId',
          'assignee_not_on_project',
          'This person is not on the project',
        );
      }
    }
    return employee;
  }

  private async checkMilestone(
    tx: TenantTx,
    projectId: string,
    milestoneId: string,
  ): Promise<void> {
    const milestone = await tx.milestone.findFirst({
      where: { id: milestoneId, projectId },
      select: { id: true },
    });
    if (!milestone) {
      throw invalid(
        'milestoneId',
        'milestone_not_in_project',
        'This milestone is not part of the project',
      );
    }
  }

  private async notify(
    tx: TenantTx,
    actor: RequestAuth,
    assignee: { id: string; userId: string | null },
    task: { projectId: string; taskId: string; taskKey: string },
  ): Promise<void> {
    if (!assignee.userId || assignee.userId === actor.userId) return;
    await this.outbox.publish(tx, 'task.assigned', { recipientUserId: assignee.userId, ...task });
  }

  // ----- helpers -------------------------------------------------------------------------------

  private async lockStatus(tx: TenantTx, id: string): Promise<TaskStatus> {
    const [row] = await tx.$queryRaw<{ status: TaskStatus }[]>`
      SELECT status FROM task WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
    if (!row) throw notFound('Task');
    return row.status;
  }

  private async commentCounts(tx: TenantTx, ids: string[]): Promise<Map<string, number>> {
    const counts = await tx.taskActivity.groupBy({
      by: ['taskId'],
      where: { taskId: { in: ids }, kind: 'comment' },
      _count: true,
    });
    return new Map(counts.map((count) => [count.taskId, count._count]));
  }

  private async find(tx: TenantTx, id: string): Promise<Row> {
    const row = await tx.task.findUnique({ where: { id }, select: SELECT });
    if (!row) throw notFound('Task');
    return row;
  }

  private async findVisible(tx: TenantTx, actor: RequestAuth, id: string): Promise<Row> {
    const visible = await this.tasks.visibleWhere(tx, actor);
    const row = await tx.task.findFirst({ where: { AND: [{ id }, visible] }, select: SELECT });
    if (!row) throw notFound('Task');
    return row;
  }

  private async present(
    tx: TenantTx,
    actor: RequestAuth,
    rows: readonly Row[],
    knownMe?: string | null,
  ): Promise<Task[]> {
    if (rows.length === 0) return [];
    const me = knownMe === undefined ? await this.access.ownEmployeeId(tx, actor) : knownMe;
    const today = await workspaceToday(tx, this.context);
    const leads = [
      ...new Set(rows.flatMap((r) => (r.project.leadEmployeeId ? [r.project.leadEmployeeId] : []))),
    ];
    const manage = await this.access.coveredLeads(actor, 'project.manage', leads);
    const comments = await this.commentCounts(
      tx,
      rows.map((row) => row.id),
    );
    const holdsManage = Boolean(actor.permissions['task.manage']);
    const allScope = actor.permissions['task.manage'] === 'all';
    return rows.map((row) => {
      const canEdit =
        holdsManage && (allScope || ProjectAccess.covers(manage, row.project.leadEmployeeId));
      const status = row.status as Task['status'];
      const dueDate = row.dueDate ? dateOut(row.dueDate) : null;
      return {
        id: row.id,
        key: taskKey(row.project.code, row.number),
        number: row.number,
        project: { id: row.project.id, code: row.project.code, name: row.project.name },
        milestone: row.milestone,
        title: row.title,
        description: row.description,
        type: row.type as Task['type'],
        status,
        priority: row.priority as Task['priority'],
        assignee: row.assignee
          ? {
              id: row.assignee.id,
              firstName: row.assignee.firstName,
              lastName: row.assignee.lastName,
            }
          : null,
        estimateHours: row.estimateHours === null ? null : Number(row.estimateHours),
        dueDate,
        doneOn: row.doneOn ? dateOut(row.doneOn) : null,
        overdue: isOverdue({ dueDate, status }, today),
        commentCount: comments.get(row.id) ?? 0,
        canEdit,
        canMove: canEdit || this.mayMove(actor, row, me),
      };
    });
  }
}
