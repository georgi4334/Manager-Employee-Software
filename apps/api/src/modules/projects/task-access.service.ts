import { Injectable } from '@nestjs/common';
import type { Actor } from '../../common/auth/authorization.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { ProjectAccess } from './project-access.service.js';

/** Who sees a task and who may edit it (docs/adr/0014-tasks.md): the task, and what is written on it (ADR 0053). */
@Injectable()
export class TaskAccess {
  constructor(private readonly access: ProjectAccess) {}

  /** Tasks of the projects the caller sees through the task scope, and tasks given to people inside it. */
  async visibleWhere(tx: TenantTx, actor: Actor): Promise<Prisma.TaskWhereInput> {
    const scope = actor.permissions['task.view'];
    if (!scope) return { id: { in: [] } };
    if (scope === 'all') return {};
    const everyone = (await tx.employee.findMany({ select: { id: true } })).map((e) => e.id);
    const allowed = [...(await this.access.allowed(actor, 'task.view', everyone))];
    const projectWhere = await this.access.visibleWhere(tx, actor, 'task.view');
    return {
      OR: [
        ...(allowed.length > 0 ? [{ assigneeEmployeeId: { in: allowed } }] : []),
        { project: projectWhere },
      ],
    };
  }

  /** May change every field: holds task.manage, and either scope "all" or leads the project (project.manage covers the lead). */
  async mayEdit(actor: Actor, leadEmployeeId: string | null): Promise<boolean> {
    const scope = actor.permissions['task.manage'];
    if (!scope) return false;
    if (scope === 'all') return true;
    return this.access.can(actor, 'project.manage', leadEmployeeId);
  }
}
