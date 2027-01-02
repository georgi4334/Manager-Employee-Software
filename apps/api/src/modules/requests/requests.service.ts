import { Injectable } from '@nestjs/common';
import {
  OPEN_REQUEST_STATUSES,
  type CreateRequest,
  type DecideRequestBody,
  type RequestItem,
  type RequestList,
  type RequestOptionList,
  type RequestQuery,
  type RequestStatus,
} from '@intime/contracts';
import type { Prisma } from '../../generated/prisma/client.js';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import { conflict, forbidden, invalid, notFound } from '../../common/errors/app-errors.js';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../../infrastructure/tenancy/tenant-db.service.js';
import { OutboxService } from '../notifications/outbox.service.js';
import { inKindOrder } from './request-kinds.service.js';
import {
  claimEmployee,
  holdEmployee,
  hrGroupUserIds,
  inHrGroup,
  KIND_LABEL,
  kindLabel,
  namedHandler,
  PERSON,
  reachablePerson,
} from './requests.shared.js';

const SELECT = {
  id: true,
  kind: { select: KIND_LABEL },
  employee: { select: { ...PERSON, userId: true } },
  body: true,
  status: true,
  handlerEmployeeId: true,
  handler: { select: PERSON },
  answer: true,
  decidedBy: { select: PERSON },
  decidedAt: true,
  closedAt: true,
  createdAt: true,
} satisfies Prisma.RequestSelect;
type Row = Prisma.RequestGetPayload<{ select: typeof SELECT }>;
type Step = 'withdraw' | 'decide' | 'finish';

/** The status each step starts from. */
const FROM: Record<Step, RequestStatus> = {
  withdraw: 'waiting',
  decide: 'waiting',
  finish: 'approved',
};
const OPEN = { in: [...OPEN_REQUEST_STATUSES] };

/** Simple requests: equipment, access, certificates (docs/adr/0055-simple-requests.md). */
@Injectable()
export class RequestsService {
  constructor(
    private readonly db: TenantDb,
    private readonly outbox: OutboxService,
  ) {}

  /** `mine`: what the caller sent, newest first. `handle`: what they still have to decide or do, oldest first. */
  list(actor: RequestAuth, query: RequestQuery): Promise<RequestList> {
    return this.db.tx(async (tx) => {
      const me = await this.me(tx, actor);
      const where: Prisma.RequestWhereInput =
        query.box === 'mine'
          ? { employee: { userId: actor.userId } }
          : {
              status: OPEN,
              AND: [this.notFrom(actor)],
              OR: [
                ...(me ? [{ handlerEmployeeId: me }] : []),
                ...(inHrGroup(actor) ? [{ handlerEmployeeId: null }] : []),
              ],
            };
      const [rows, total] = await Promise.all([
        tx.request.findMany({
          where,
          select: SELECT,
          orderBy:
            query.box === 'mine'
              ? [{ createdAt: 'desc' }, { id: 'desc' }]
              : // "waiting" before "approved"
                [{ status: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
        tx.request.count({ where }),
      ]);
      return {
        items: rows.map((row) => this.present(actor, me, row)),
        total,
        page: query.page,
        pageSize: query.pageSize,
      };
    });
  }

  /** What the caller can ask for, and who would take care of it at this moment. */
  options(actor: RequestAuth): Promise<RequestOptionList> {
    return this.db.tx(async (tx) => {
      const sender = await this.sender(tx, actor);
      const kinds = await tx.requestKind.findMany({ where: { isActive: true } });
      const items = [];
      for (const kind of inKindOrder(kinds)) {
        const handler = await this.handlerFor(tx, kind, sender);
        items.push({
          ...kindLabel(kind),
          goesTo: handler && {
            id: handler.id,
            firstName: handler.firstName,
            lastName: handler.lastName,
          },
        });
      }
      return { items };
    });
  }

  create(actor: RequestAuth, body: CreateRequest): Promise<RequestItem> {
    return this.db.tx(async (tx) => {
      const sender = await this.sender(tx, actor);
      const kind = await tx.requestKind.findFirst({ where: { id: body.kindId, isActive: true } });
      if (!kind) throw invalid('kindId', 'unknown_kind', 'This kind does not exist or is off');

      // The sender first, then the handler, like a departure: it moves the reports up before it ends the leaver's
      // record. The other way round the two could wait for each other. The manager counts as of then.
      await holdEmployee(tx, sender.id);
      const named = namedHandler(kind, await this.sender(tx, actor));
      if (named) await holdEmployee(tx, named);
      const handler = named ? await reachablePerson(tx, named) : null;

      const row = await tx.request.create({
        data: {
          employeeId: sender.id,
          kindId: kind.id,
          body: body.body,
          handlerEmployeeId: handler?.id ?? null,
        },
        select: SELECT,
      });
      await this.announce(
        tx,
        row.id,
        handler ? [handler.userId] : await hrGroupUserIds(tx, actor.userId),
      );
      return this.present(actor, sender.id, row);
    });
  }

  withdraw(actor: RequestAuth, id: string): Promise<RequestItem> {
    return this.step(actor, id, 'withdraw', () => ({ status: 'withdrawn', closedAt: new Date() }));
  }

  decide(actor: RequestAuth, id: string, body: DecideRequestBody): Promise<RequestItem> {
    return this.step(actor, id, 'decide', (me) => {
      const now = new Date();
      return {
        status: body.decision,
        answer: body.answer,
        decidedByEmployeeId: me,
        decidedAt: now,
        closedAt: body.decision === 'declined' ? now : null,
      };
    });
  }

  finish(actor: RequestAuth, id: string): Promise<RequestItem> {
    return this.step(actor, id, 'finish', () => ({ status: 'done', closedAt: new Date() }));
  }

  /**
   * Somebody left, inside that transaction: their open requests end, and what they took care of goes to HR, which is
   * told. Kinds that named them go to HR too.
   */
  async onEmployeeDeactivated(tx: TenantTx, employeeId: string): Promise<void> {
    await tx.request.updateMany({
      where: { employeeId, status: OPEN },
      data: { status: 'withdrawn', closedAt: new Date() },
    });
    await tx.requestKind.updateMany({
      where: { handlerEmployeeId: employeeId },
      data: { handler: 'hr', handlerEmployeeId: null },
    });
    await this.handToHr(tx, employeeId);
  }

  /** Somebody cannot sign in any more but stays: HR takes over what they had to do. Their own requests stay. */
  async onAccountDisabled(tx: TenantTx, userId: string): Promise<void> {
    const employee = await tx.employee.findFirst({ where: { userId }, select: { id: true } });
    if (!employee) return;
    await claimEmployee(tx, employee.id);
    await this.handToHr(tx, employee.id);
  }

  // ----- helpers -------------------------------------------------------------------------------

  /** The open requests somebody takes care of go to the HR group, which is told. */
  private async handToHr(tx: TenantTx, employeeId: string): Promise<void> {
    const left = await tx.request.findMany({
      where: { handlerEmployeeId: employeeId, status: OPEN },
      select: { id: true, employee: { select: { userId: true } } },
    });
    if (left.length === 0) return;
    await tx.request.updateMany({
      where: { id: { in: left.map((row) => row.id) } },
      data: { handlerEmployeeId: null },
    });
    for (const row of left) {
      await this.announce(tx, row.id, await hrGroupUserIds(tx, row.employee.userId));
    }
  }

  /**
   * One step of a request. The update only counts on the status the step starts from, so of two people who act at the
   * same moment the first one wins. A request the caller has no part in is not found.
   */
  private step(
    actor: RequestAuth,
    id: string,
    step: Step,
    change: (me: string | null) => Prisma.RequestUncheckedUpdateManyInput,
  ): Promise<RequestItem> {
    return this.db.tx(async (tx) => {
      const me = await this.me(tx, actor);
      const row = await tx.request.findUnique({ where: { id }, select: SELECT });
      const isSender = row?.employee.userId === actor.userId;
      if (!row || (!isSender && !this.handles(actor, me, row))) throw notFound('Request');
      if (isSender !== (step === 'withdraw')) {
        throw forbidden(
          isSender ? 'Nobody decides their own request' : 'Only the sender takes a request back',
        );
      }
      const { count } = await tx.request.updateMany({
        // The handler too: it may have gone to HR since it was read.
        where: { id, status: FROM[step], handlerEmployeeId: row.handlerEmployeeId },
        data: change(me),
      });
      if (count !== 1) throw conflict('status', 'Somebody was faster, or this is already settled');
      if (!isSender && row.employee.userId) {
        await this.outbox.publish(tx, 'request.updated', {
          recipientUserId: row.employee.userId,
          requestId: id,
        });
      }
      const updated = await tx.request.findUniqueOrThrow({ where: { id }, select: SELECT });
      return this.present(actor, me, updated);
    });
  }

  private async announce(tx: TenantTx, requestId: string, recipientUserIds: string[]) {
    if (recipientUserIds.length === 0) return;
    await this.outbox.publish(tx, 'request.received', { recipientUserIds, requestId });
  }

  private handlerFor(
    tx: TenantTx,
    kind: { handler: string; handlerEmployeeId: string | null },
    sender: { id: string; managerId: string | null },
  ) {
    const named = namedHandler(kind, sender);
    return named ? reachablePerson(tx, named) : null;
  }

  /** The caller's employee record. An account without one can still belong to the HR group. */
  private async me(tx: TenantTx, actor: RequestAuth): Promise<string | null> {
    const employee = await tx.employee.findFirst({
      where: { userId: actor.userId, status: 'active' },
      select: { id: true },
    });
    return employee?.id ?? null;
  }

  private async sender(tx: TenantTx, actor: RequestAuth) {
    const employee = await tx.employee.findFirst({
      where: { userId: actor.userId, status: 'active' },
      select: { id: true, managerId: true },
    });
    if (!employee) throw forbidden('Only employees send requests');
    return employee;
  }

  /** Requests of other people. Spelled with OR: a sender without an account is another person too. */
  private notFrom(actor: RequestAuth): Prisma.RequestWhereInput {
    return {
      OR: [{ employee: { userId: null } }, { employee: { userId: { not: actor.userId } } }],
    };
  }

  /** The named person, or anybody of HR when nobody is named; never the sender. */
  private handles(actor: RequestAuth, me: string | null, row: Row): boolean {
    if (row.employee.userId === actor.userId) return false;
    return row.handlerEmployeeId === null ? inHrGroup(actor) : row.handlerEmployeeId === me;
  }

  private present(actor: RequestAuth, me: string | null, row: Row): RequestItem {
    const { id, firstName, lastName, userId } = row.employee;
    const handles = this.handles(actor, me, row);
    return {
      id: row.id,
      kind: kindLabel(row.kind),
      employee: { id, firstName, lastName },
      body: row.body,
      status: row.status as RequestStatus,
      handler: row.handler,
      answer: row.answer,
      decidedBy: row.decidedBy,
      decidedAt: row.decidedAt?.toISOString() ?? null,
      closedAt: row.closedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      canWithdraw: userId === actor.userId && row.status === FROM.withdraw,
      canDecide: handles && row.status === FROM.decide,
      canFinish: handles && row.status === FROM.finish,
    };
  }
}
