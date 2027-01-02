import { Inject, Injectable } from '@nestjs/common';
import {
  MAX_CALENDAR_LINKS,
  type CalendarLink,
  type CalendarLinkCreated,
  type CalendarLinkKind,
  type CalendarLinkList,
  type CalendarLinkPart,
  type CreateCalendarLinkRequest,
  type UpdateCalendarLinkRequest,
} from '@intime/contracts';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import { conflict, forbidden, notFound } from '../../common/errors/app-errors.js';
import { APP_CONFIG } from '../../config/config.module.js';
import type { Env } from '../../config/env.js';
import { TenantContext, type TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../../infrastructure/tenancy/tenant-db.service.js';
import { randomToken, sha256 } from '../auth/crypto.js';
import { OutboxService } from '../notifications/outbox.service.js';

const LINK = { id: true, kind: true, parts: true, createdAt: true, lastReadAt: true } as const;

interface Row {
  id: string;
  kind: string;
  parts: string[];
  createdAt: Date;
  lastReadAt: Date | null;
}

const present = (row: Row): CalendarLink => ({
  id: row.id,
  kind: row.kind as CalendarLinkKind,
  parts: row.parts as CalendarLinkPart[],
  createdAt: row.createdAt.toISOString(),
  lastReadAt: row.lastReadAt?.toISOString() ?? null,
});

/** The calendars a person connected (docs/adr/0054-calendar-link.md). Everybody sees and changes their own only. */
@Injectable()
export class CalendarLinksService {
  constructor(
    @Inject(APP_CONFIG) private readonly env: Env,
    private readonly db: TenantDb,
    private readonly context: TenantContext,
    private readonly outbox: OutboxService,
  ) {}

  list(actor: RequestAuth): Promise<CalendarLinkList> {
    return this.db.tx(async (tx) => {
      const rows = await tx.calendarLink.findMany({
        where: { userId: actor.userId },
        orderBy: { id: 'asc' },
        select: LINK,
      });
      return { enabled: await this.enabled(tx), items: rows.map(present) };
    });
  }

  /** The address is in this answer and nowhere else: only its hash is stored. */
  create(actor: RequestAuth, body: CreateCalendarLinkRequest): Promise<CalendarLinkCreated> {
    return this.db.tx(async (tx) => {
      if (!(await this.enabled(tx))) throw forbidden('Calendar links are switched off');
      // One at a time per person, or two requests at once would pass the limit.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`calendar-links:${actor.userId}`}))`;
      const count = await tx.calendarLink.count({ where: { userId: actor.userId } });
      if (count >= MAX_CALENDAR_LINKS) throw conflict('limit', 'Too many connected calendars');
      const secret = randomToken();
      const row = await tx.calendarLink.create({
        data: {
          userId: actor.userId,
          kind: body.kind,
          parts: body.parts,
          tokenHash: sha256(secret),
        },
        select: LINK,
      });
      // So nobody makes one unnoticed, e.g. at a computer that was left open.
      await this.outbox.publish(tx, 'calendar.connected', {
        recipientUserId: actor.userId,
        linkId: row.id,
      });
      const web = this.env.WEB_APP_URL.replace(/\/$/, '');
      return { link: present(row), address: `${web}/api/v1/calendar/feed/${secret}.ics` };
    });
  }

  update(actor: RequestAuth, id: string, body: UpdateCalendarLinkRequest): Promise<CalendarLink> {
    return this.db.tx(async (tx) => {
      const own = { id, userId: actor.userId };
      const { count } = await tx.calendarLink.updateMany({
        where: own,
        data: { parts: body.parts },
      });
      if (count === 0) throw notFound('Calendar link');
      return present(await tx.calendarLink.findFirstOrThrow({ where: own, select: LINK }));
    });
  }

  remove(actor: RequestAuth, id: string): Promise<void> {
    return this.db.tx(async (tx) => {
      const { count } = await tx.calendarLink.deleteMany({ where: { id, userId: actor.userId } });
      if (count === 0) throw notFound('Calendar link');
    });
  }

  /** Somebody left: their addresses end in the same transaction. */
  async onEmployeeDeactivated(tx: TenantTx, employeeId: string): Promise<void> {
    const employee = await tx.employee.findUnique({
      where: { id: employeeId },
      select: { userId: true },
    });
    if (employee?.userId) await tx.calendarLink.deleteMany({ where: { userId: employee.userId } });
  }

  private async enabled(tx: TenantTx): Promise<boolean> {
    const tenant = await tx.tenant.findUniqueOrThrow({
      where: { id: this.context.requireTenantId() },
      select: { calendarLinksEnabled: true },
    });
    return tenant.calendarLinksEnabled;
  }
}
