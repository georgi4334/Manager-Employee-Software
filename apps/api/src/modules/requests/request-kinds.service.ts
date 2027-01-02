import { Injectable } from '@nestjs/common';
import {
  BUILT_IN_REQUEST_KINDS,
  MAX_REQUEST_KINDS,
  REQUEST_KIND_KEYS,
  type CreateRequestKindBody,
  type RequestHandler,
  type RequestKind,
  type RequestKindList,
  type UpdateRequestKindBody,
} from '@intime/contracts';
import type { Prisma } from '../../generated/prisma/client.js';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import { conflict, guardUnique, invalid, notFound } from '../../common/errors/app-errors.js';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../../infrastructure/tenancy/tenant-db.service.js';
import { AuditService } from '../audit/audit.service.js';
import { holdEmployee, KIND_LABEL, kindLabel, PERSON, reachablePerson } from './requests.shared.js';

const SELECT = {
  ...KIND_LABEL,
  handler: true,
  handlerEmployeeId: true,
  handlerEmployee: { select: PERSON },
  isActive: true,
} satisfies Prisma.RequestKindSelect;
type Row = Prisma.RequestKindGetPayload<{ select: typeof SELECT }>;

const present = (row: Row): RequestKind => ({
  ...kindLabel(row),
  handler: row.handler as RequestHandler,
  handlerEmployee: row.handlerEmployee,
  isActive: row.isActive,
});

/** The built-in kinds first, in their fixed order, then the workspace's own by name. */
export function inKindOrder<T extends { key: string | null; name: string | null }>(
  rows: readonly T[],
): T[] {
  const place = (row: T) => {
    const index = (REQUEST_KIND_KEYS as string[]).indexOf(row.key ?? '');
    return index === -1 ? REQUEST_KIND_KEYS.length : index;
  };
  return [...rows].sort(
    (a, b) => place(a) - place(b) || (a.name ?? '').localeCompare(b.name ?? ''),
  );
}

/** What people can ask for and who takes care of it (docs/adr/0055-simple-requests.md). */
@Injectable()
export class RequestKindsService {
  constructor(
    private readonly db: TenantDb,
    private readonly audit: AuditService,
  ) {}

  /** The built-in kinds of a new workspace. Idempotent. */
  async ensureDefaults(tx: TenantTx): Promise<void> {
    await tx.requestKind.createMany({
      data: REQUEST_KIND_KEYS.map((key) => ({
        key,
        handler: BUILT_IN_REQUEST_KINDS[key].handler,
      })),
      skipDuplicates: true,
    });
  }

  list(): Promise<RequestKindList> {
    return this.db.tx(async (tx) => ({
      items: inKindOrder(await tx.requestKind.findMany({ select: SELECT })).map(present),
    }));
  }

  create(actor: RequestAuth, body: CreateRequestKindBody): Promise<RequestKind> {
    return this.db.tx(async (tx) => {
      const existing = await tx.requestKind.findMany({ select: { id: true, name: true } });
      if (existing.length >= MAX_REQUEST_KINDS) {
        throw conflict('limit', `At most ${MAX_REQUEST_KINDS} kinds`);
      }
      this.assertNameFree(existing, body.name);
      await this.assertPerson(tx, body.handlerEmployeeId);
      const row = await guardUnique(
        () => tx.requestKind.create({ data: body, select: SELECT }),
        'name',
      );
      await this.audit.record(tx, {
        actorUserId: actor.userId,
        action: 'request_kind.created',
        entity: 'request_kind',
        entityId: row.id,
      });
      return present(row);
    });
  }

  update(actor: RequestAuth, id: string, body: UpdateRequestKindBody): Promise<RequestKind> {
    return this.db.tx(async (tx) => {
      const row = await tx.requestKind.findUnique({ where: { id }, select: SELECT });
      if (!row) throw notFound('Kind');
      if (body.name === null && row.key === null) {
        throw invalid('name', 'required', 'Only a built-in kind has a name of its own');
      }
      const changed = (['name', 'handler', 'handlerEmployeeId', 'isActive'] as const).filter(
        (field) => row[field] !== body[field],
      );
      if (changed.length === 0) return present(row);
      if (changed.includes('name') && body.name !== null) {
        const others = await tx.requestKind.findMany({
          where: { id: { not: id } },
          select: { id: true, name: true },
        });
        this.assertNameFree(others, body.name);
      }
      if (changed.includes('handlerEmployeeId')) {
        await this.assertPerson(tx, body.handlerEmployeeId);
      }
      const updated = await guardUnique(
        () => tx.requestKind.update({ where: { id }, data: body, select: SELECT }),
        'name',
      );
      await this.audit.record(tx, {
        actorUserId: actor.userId,
        action: 'request_kind.updated',
        entity: 'request_kind',
        entityId: id,
        after: { fields: changed },
      });
      return present(updated);
    });
  }

  // ----- helpers -------------------------------------------------------------------------------

  private assertNameFree(rows: readonly { name: string | null }[], name: string): void {
    if (rows.some((row) => row.name?.toLowerCase() === name.toLowerCase())) {
      throw conflict('name', 'There is a kind with this name');
    }
  }

  private async assertPerson(tx: TenantTx, employeeId: string | null): Promise<void> {
    if (employeeId === null) return;
    await holdEmployee(tx, employeeId);
    if (!(await reachablePerson(tx, employeeId))) {
      throw invalid(
        'handlerEmployeeId',
        'unknown_employee',
        'This person does not exist, left, or cannot sign in',
      );
    }
  }
}
