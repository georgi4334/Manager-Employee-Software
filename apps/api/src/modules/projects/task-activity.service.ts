import { Injectable } from '@nestjs/common';
import {
  TASK_ACTIVITY_PAGE,
  mentionedIds,
  taskKey,
  type CommentRequest,
  type TaskActivity,
  type TaskActivityList,
  type TaskActivityQuery,
  type TaskComment,
  type TaskPeople,
  type TaskPerson,
  type TaskStatus,
} from '@intime/contracts';
import type { Prisma } from '../../generated/prisma/client.js';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import { forbidden, guardReferenced, invalid, notFound } from '../../common/errors/app-errors.js';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../../infrastructure/tenancy/tenant-db.service.js';
import { AuditService } from '../audit/audit.service.js';
import { OutboxService } from '../notifications/outbox.service.js';
import { PermissionsService } from '../roles/permissions.service.js';
import { ProjectAccess } from './project-access.service.js';
import { TaskAccess } from './task-access.service.js';

const PERSON = { id: true, firstName: true, lastName: true } as const;
const SELECT = {
  id: true,
  kind: true,
  authorEmployeeId: true,
  body: true,
  fromStatus: true,
  toStatus: true,
  createdAt: true,
  editedAt: true,
  author: { select: PERSON },
} satisfies Prisma.TaskActivitySelect;
type Row = Prisma.TaskActivityGetPayload<{ select: typeof SELECT }>;

const TASK = {
  id: true,
  number: true,
  projectId: true,
  assigneeEmployeeId: true,
  project: { select: { code: true, leadEmployeeId: true } },
} satisfies Prisma.TaskSelect;
type TaskRow = Prisma.TaskGetPayload<{ select: typeof TASK }>;

/** The talk on a task: comments, and the moves in between (docs/adr/0053-comments-on-tasks.md). */
@Injectable()
export class TaskActivityService {
  constructor(
    private readonly db: TenantDb,
    private readonly access: ProjectAccess,
    private readonly tasks: TaskAccess,
    private readonly permissions: PermissionsService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  list(actor: RequestAuth, taskId: string, query: TaskActivityQuery): Promise<TaskActivityList> {
    return this.db.tx(async (tx) => {
      const task = await this.findTask(tx, actor, taskId);
      const me = await this.access.ownEmployeeId(tx, actor);
      const rows = await tx.taskActivity.findMany({
        // Ids are time-ordered, so this is newest first and the cursor is stable.
        where: { taskId, ...(query.before ? { id: { lt: query.before } } : {}) },
        select: SELECT,
        orderBy: { id: 'desc' },
        take: TASK_ACTIVITY_PAGE + 1,
      });
      const page = rows.slice(0, TASK_ACTIVITY_PAGE);
      return {
        items: await this.present(tx, actor, task, me, page),
        nextCursor: rows.length > page.length ? (page.at(-1)?.id ?? null) : null,
        canComment: me !== null,
      };
    });
  }

  /** Who can be mentioned on this task, without the person asking. */
  people(actor: RequestAuth, taskId: string): Promise<TaskPeople> {
    return this.db.tx(async (tx) => {
      const task = await this.findTask(tx, actor, taskId);
      const me = await this.access.ownEmployeeId(tx, actor);
      const items = await tx.employee.findMany({
        where: { AND: [this.mentionable(task), me ? { id: { not: me } } : {}] },
        select: PERSON,
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }, { id: 'asc' }],
      });
      return { items };
    });
  }

  create(actor: RequestAuth, taskId: string, body: CommentRequest): Promise<TaskComment> {
    return this.db.tx(async (tx) => {
      const task = await this.findTask(tx, actor, taskId);
      const me = await this.author(tx, actor);
      const mentioned = mentionedIds(body.text);
      await this.checkMentions(tx, task, mentioned);
      const row = await guardReferenced(
        () =>
          tx.taskActivity.create({
            data: { taskId, kind: 'comment', authorEmployeeId: me, body: body.text },
            select: SELECT,
          }),
        'task',
        'The task was deleted',
      );
      await this.tell(tx, actor, task, mentioned, true);
      return this.presentComment(tx, actor, task, me, row);
    });
  }

  /** Only the author changes a comment; people who are new in it are told, nobody else. */
  update(
    actor: RequestAuth,
    taskId: string,
    commentId: string,
    body: CommentRequest,
  ): Promise<TaskComment> {
    return this.db.tx(async (tx) => {
      const task = await this.findTask(tx, actor, taskId);
      const row = await this.findComment(tx, taskId, commentId);
      const me = await this.author(tx, actor);
      if (row.authorEmployeeId !== me) throw forbidden('Only the author can change a comment');
      if (row.body === body.text) return this.presentComment(tx, actor, task, me, row);

      const before = new Set(mentionedIds(row.body ?? ''));
      const added = mentionedIds(body.text).filter((id) => !before.has(id));
      await this.checkMentions(tx, task, added);
      const changed = await tx.taskActivity.update({
        where: { id: commentId },
        data: { body: body.text, editedAt: new Date() },
        select: SELECT,
      });
      await this.tell(tx, actor, task, added, false);
      return this.presentComment(tx, actor, task, me, changed);
    });
  }

  /** The author takes it back, or whoever may edit the task removes it (audited, without the text). */
  remove(actor: RequestAuth, taskId: string, commentId: string): Promise<void> {
    return this.db.tx(async (tx) => {
      const task = await this.findTask(tx, actor, taskId);
      const row = await this.findComment(tx, taskId, commentId);
      const me = await this.access.ownEmployeeId(tx, actor);
      const own = me !== null && row.authorEmployeeId === me;
      if (!own && !(await this.tasks.mayEdit(actor, task.project.leadEmployeeId))) {
        throw forbidden('Only the author or whoever may edit the task can delete a comment');
      }
      await tx.taskActivity.delete({ where: { id: commentId } });
      if (own) return;
      await this.audit.record(tx, {
        actorUserId: actor.userId,
        action: 'task.comment_removed',
        entity: 'task',
        entityId: taskId,
        after: { commentId, projectId: task.projectId },
      });
    });
  }

  // ----- rules ---------------------------------------------------------------------------------

  /** Active people who lead the project, are on it, have the task or commented on it. */
  private mentionable(task: TaskRow): Prisma.EmployeeWhereInput {
    const named = [task.project.leadEmployeeId, task.assigneeEmployeeId].filter(
      (id) => id !== null,
    );
    return {
      status: 'active',
      OR: [
        { id: { in: named } },
        { projectAssignments: { some: { projectId: task.projectId } } },
        { taskActivity: { some: { taskId: task.id, kind: 'comment' } } },
      ],
    };
  }

  private async checkMentions(tx: TenantTx, task: TaskRow, ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    const known = await tx.employee.count({
      where: { AND: [{ id: { in: [...ids] } }, this.mentionable(task)] },
    });
    if (known !== ids.length) {
      throw invalid(
        'text',
        'unknown_employee',
        'Somebody mentioned has nothing to do with the task',
      );
    }
  }

  /**
   * Tells the people mentioned and, about a new comment, whoever has the task, the project lead and everybody who
   * commented. Never the author, and only people who can still see the task.
   */
  private async tell(
    tx: TenantTx,
    actor: RequestAuth,
    task: TaskRow,
    mentioned: readonly string[],
    isNew: boolean,
  ): Promise<void> {
    const involved = [task.project.leadEmployeeId, task.assigneeEmployeeId].filter(
      (id) => id !== null,
    );
    const people = await tx.employee.findMany({
      where: {
        status: 'active',
        userId: { not: null },
        OR: [
          { id: { in: [...mentioned, ...(isNew ? involved : [])] } },
          ...(isNew ? [{ taskActivity: { some: { taskId: task.id, kind: 'comment' } } }] : []),
        ],
      },
      select: { id: true, userId: true },
    });
    const others = people.filter((person) => person.userId !== actor.userId);
    if (others.length === 0) return;

    const staffed = await tx.projectAssignment.findMany({
      where: { projectId: task.projectId },
      select: { employeeId: true },
    });
    const onTask = [...new Set([...involved, ...staffed.map((row) => row.employeeId)])];
    const params = {
      projectId: task.projectId,
      taskId: task.id,
      taskKey: taskKey(task.project.code, task.number),
    };
    for (const person of others) {
      const recipientUserId = person.userId!;
      if (!(await this.stillSees(tx, recipientUserId, onTask))) continue;
      const type = mentioned.includes(person.id) ? 'task.mentioned' : 'task.commented';
      await this.outbox.publish(tx, type, { recipientUserId, ...params });
    }
  }

  /** The same rule as TaskAccess.visibleWhere, for somebody else: their scope reaches a person of the task. */
  private async stillSees(
    tx: TenantTx,
    userId: string,
    onTask: readonly string[],
  ): Promise<boolean> {
    const { permissions } = await this.permissions.forUser(tx, userId);
    if (permissions['task.view'] === 'all') return true;
    return (await this.access.allowed({ userId, permissions }, 'task.view', onTask)).size > 0;
  }

  // ----- helpers -------------------------------------------------------------------------------

  private async findTask(tx: TenantTx, actor: RequestAuth, id: string): Promise<TaskRow> {
    const visible = await this.tasks.visibleWhere(tx, actor);
    const task = await tx.task.findFirst({ where: { AND: [{ id }, visible] }, select: TASK });
    if (!task) throw notFound('Task');
    return task;
  }

  private async findComment(tx: TenantTx, taskId: string, id: string): Promise<Row> {
    const row = await tx.taskActivity.findFirst({
      where: { id, taskId, kind: 'comment' },
      select: SELECT,
    });
    if (!row) throw notFound('Comment');
    return row;
  }

  private async author(tx: TenantTx, actor: RequestAuth): Promise<string> {
    const me = await this.access.ownEmployeeId(tx, actor);
    if (!me) throw forbidden('Only employees write comments');
    return me;
  }

  private async presentComment(
    tx: TenantTx,
    actor: RequestAuth,
    task: TaskRow,
    me: string,
    row: Row,
  ): Promise<TaskComment> {
    return (await this.present(tx, actor, task, me, [row]))[0] as TaskComment;
  }

  private async present(
    tx: TenantTx,
    actor: RequestAuth,
    task: TaskRow,
    me: string | null,
    rows: readonly Row[],
  ): Promise<TaskActivity[]> {
    const ids = [...new Set(rows.flatMap((row) => mentionedIds(row.body ?? '')))];
    const named =
      ids.length > 0
        ? await tx.employee.findMany({ where: { id: { in: ids } }, select: PERSON })
        : [];
    const people = new Map<string, TaskPerson>(named.map((person) => [person.id, person]));
    const mayEdit = await this.tasks.mayEdit(actor, task.project.leadEmployeeId);
    return rows.map((row): TaskActivity => {
      const entry = { id: row.id, author: row.author, createdAt: row.createdAt.toISOString() };
      if (row.kind === 'status') {
        return {
          ...entry,
          kind: 'status',
          fromStatus: row.fromStatus as TaskStatus,
          toStatus: row.toStatus as TaskStatus,
        };
      }
      const text = row.body ?? '';
      const own = me !== null && row.authorEmployeeId === me;
      return {
        ...entry,
        kind: 'comment',
        editedAt: row.editedAt?.toISOString() ?? null,
        text,
        mentions: mentionedIds(text).flatMap((id) => people.get(id) ?? []),
        canEdit: own,
        canDelete: own || mayEdit,
      };
    });
  }
}
