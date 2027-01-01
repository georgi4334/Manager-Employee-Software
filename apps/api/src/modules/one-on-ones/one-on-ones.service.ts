import { Injectable } from '@nestjs/common';
import {
  MAX_ACTION_ITEMS,
  MAX_ITEMS_FROM_BEFORE,
  MAX_ONE_ON_ONE_MINUTES,
  addDays,
  daysBetween,
  seriesInstant,
  todayIn,
  utcToZoned,
  zonedToUtc,
  type CreateActionItemRequest,
  type CreateOneOnOneRequest,
  type EarlierActionItem,
  type OneOnOneCalendar,
  type OneOnOneCalendarQuery,
  type OneOnOneDetail,
  type OneOnOneList,
  type OneOnOneMode,
  type OneOnOnePeople,
  type OneOnOneQuery,
  type UpdateActionItemRequest,
  type UpdateOneOnOneRequest,
} from '@intime/contracts';
import type { Prisma } from '../../generated/prisma/client.js';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import { AuthorizationService } from '../../common/auth/authorization.service.js';
import { TenantContext, type TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../../infrastructure/tenancy/tenant-db.service.js';
import { OutboxService } from '../notifications/outbox.service.js';
import { dateIn, dateOut } from '../../infrastructure/prisma/db-values.js';
import { conflict, forbidden, invalid, notFound } from '../../common/errors/app-errors.js';
import {
  cancelAhead,
  endFollowing,
  fillSeries,
  moveFollowing,
  openSeries,
  remindedFromStart,
  type Pairs,
} from './one-on-one-series.js';
import {
  ACTION_ITEM,
  MEETING,
  WHEN,
  actionItemOf,
  calendarItemOf,
  name,
  statusOf,
  summaryOf,
  type Row,
  type View,
} from './one-on-ones.view.js';

/** The first instant of today: a planned meeting before it counts as held. */
const dayStart = ({ today, zone }: View): Date => seriesInstant(today, '00:00', zone);

/** 1:1 meetings between a person and their manager (docs/adr/0020-one-on-ones.md, 0052). */
@Injectable()
export class OneOnOnesService {
  constructor(
    private readonly db: TenantDb,
    private readonly context: TenantContext,
    private readonly authz: AuthorizationService,
    private readonly outbox: OutboxService,
  ) {}

  people(actor: RequestAuth): Promise<OneOnOnePeople> {
    return this.db.tx(async (tx) => {
      const me = await this.me(tx, actor);
      const me2 = await tx.employee.findUniqueOrThrow({
        where: { id: me },
        select: {
          manager: { select: { id: true, firstName: true, lastName: true, status: true } },
        },
      });
      const reports = await tx.employee.findMany({
        where: { managerId: me, status: 'active' },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }, { id: 'asc' }],
        select: { id: true, firstName: true, lastName: true },
      });
      const allowed = await this.authz.allowedEmployees(
        actor,
        'one_on_one.manage',
        reports.map((r) => r.id),
      );
      const items: OneOnOnePeople['items'] = [];
      if (me2.manager?.status === 'active') {
        items.push({ ...name(me2.manager), relation: 'manager' });
      }
      for (const r of reports)
        if (allowed.has(r.id)) items.push({ ...name(r), relation: 'report' });
      return { items };
    });
  }

  list(actor: RequestAuth, query: OneOnOneQuery): Promise<OneOnOneList> {
    return this.db.tx(async (tx) => {
      const view = await this.view(tx, await this.me(tx, actor));
      const mine = { OR: [{ managerEmployeeId: view.me }, { employeeId: view.me }] };
      const ahead = { status: 'scheduled', scheduledAt: { gte: dayStart(view) } };
      const past = {
        OR: [{ status: { not: 'scheduled' } }, { scheduledAt: { lt: dayStart(view) } }],
      };
      // Of every series only the next meeting; the later ones are in the calendar.
      const next = await tx.oneOnOne.findMany({
        where: { ...mine, ...ahead, seriesId: { not: null } },
        distinct: ['seriesId'],
        orderBy: [{ seriesId: 'asc' }, { scheduledAt: 'asc' }, { id: 'asc' }],
        select: { id: true },
      });
      const upcoming = {
        ...ahead,
        OR: [{ seriesId: null }, { id: { in: next.map((m) => m.id) } }],
      };
      const shown = { upcoming, past, all: { OR: [upcoming, past] } }[query.status];
      const where: Prisma.OneOnOneWhereInput = { AND: [mine, shown] };
      const [rows, total] = await Promise.all([
        tx.oneOnOne.findMany({
          where,
          select: MEETING,
          orderBy: [{ scheduledAt: query.status === 'upcoming' ? 'asc' : 'desc' }, { id: 'asc' }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
        tx.oneOnOne.count({ where }),
      ]);
      return {
        items: rows.map((row) => summaryOf(row, view)),
        total,
        page: query.page,
        pageSize: query.pageSize,
      };
    });
  }

  /** The caller's meetings in the calendar: who, when and how often, never what about (ADR 0052). */
  calendar(actor: RequestAuth, { from, to }: OneOnOneCalendarQuery): Promise<OneOnOneCalendar> {
    return this.db.tx(async (tx) => {
      const employee = await this.employeeOf(tx, actor);
      if (!employee) return { items: [] };
      const view = await this.view(tx, employee.id);
      const rows = await tx.oneOnOne.findMany({
        where: {
          OR: [{ managerEmployeeId: view.me }, { employeeId: view.me }],
          status: { not: 'cancelled' },
          scheduledAt: {
            // one that starts late may end on the first day
            gte: new Date(
              seriesInstant(from, '00:00', view.zone).getTime() - MAX_ONE_ON_ONE_MINUTES * 60_000,
            ),
            lt: seriesInstant(addDays(to, 1), '00:00', view.zone),
          },
        },
        select: WHEN,
        orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
      });
      return {
        items: rows.map((row) => calendarItemOf(row, view)).filter((item) => item.endDate >= from),
      };
    });
  }

  get(actor: RequestAuth, id: string): Promise<OneOnOneDetail> {
    return this.db.tx(async (tx) => this.reread(tx, await this.me(tx, actor), id));
  }

  create(actor: RequestAuth, body: CreateOneOnOneRequest): Promise<OneOnOneDetail> {
    return this.db.tx(async (tx) => {
      const me = await this.me(tx, actor);
      const targetId = body.employeeId ?? me;
      const target = await tx.employee.findFirst({
        where: { id: targetId, status: 'active' },
        select: { id: true, managerId: true, manager: { select: { status: true } } },
      });
      if (!target) {
        throw invalid(
          'employeeId',
          'unknown_employee',
          'This person does not exist or is not active',
        );
      }
      if (!(await this.authz.can(actor, 'one_on_one.manage', { ownerEmployeeId: targetId }))) {
        throw forbidden('Not allowed to schedule a 1:1 with this person');
      }
      if (targetId === me) {
        if (!target.managerId || target.manager?.status !== 'active') {
          throw invalid('employeeId', 'no_manager', 'You have no manager to meet');
        }
      } else if (target.managerId !== me) {
        throw forbidden('You can schedule a 1:1 with your own manager or a direct report only');
      }
      const now = new Date();
      const zone = await this.zone(tx);
      const scheduledAt = this.instant(body.date, body.time, zone);
      const pair = {
        managerEmployeeId: targetId === me ? target.managerId! : me,
        employeeId: targetId,
        durationMinutes: body.durationMinutes,
      };
      const seriesId = body.repeatWeeks
        ? await openSeries(
            tx,
            {
              ...pair,
              intervalWeeks: body.repeatWeeks,
              date: body.date,
              time: body.time,
            },
            todayIn(zone, now),
            now,
          )
        : null;
      const created = await tx.oneOnOne.create({
        data: {
          ...pair,
          scheduledAt,
          agenda: body.agenda ?? null,
          remindedAt: remindedFromStart(scheduledAt, zone, now),
          ...(seriesId ? { seriesId, seriesDate: dateIn(body.date) } : {}),
        },
        select: { id: true },
      });
      if (seriesId) await fillSeries(tx, seriesId, zone, now);
      const row = await this.find(tx, me, created.id);
      await this.notify(tx, row, me, 'scheduled', body.date);
      return this.detail(tx, await this.view(tx, me), row);
    });
  }

  update(
    actor: RequestAuth,
    id: string,
    body: UpdateOneOnOneRequest,
    mode: OneOnOneMode = 'this',
  ): Promise<OneOnOneDetail> {
    return this.db.tx(async (tx) => {
      const me = await this.me(tx, actor);
      const row = await this.find(tx, me, id);
      this.assertOpen(row);
      const view = await this.view(tx, me);
      if (mode === 'following') {
        await this.updateFollowing(tx, view, row, body);
        return this.reread(tx, me, id);
      }
      const { zone } = view;
      const isManager = row.managerEmployeeId === me;
      const data: Prisma.OneOnOneUpdateInput = {
        ...(body.durationMinutes !== undefined ? { durationMinutes: body.durationMinutes } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.agenda !== undefined ? { agenda: body.agenda } : {}),
        ...(body.sharedNotes !== undefined ? { sharedNotes: body.sharedNotes } : {}),
        ...(body.privateNotes !== undefined
          ? isManager
            ? { privateNotesManager: body.privateNotes }
            : { privateNotesEmployee: body.privateNotes }
          : {}),
      };
      let rescheduledTo: string | null = null;
      if (body.date !== undefined && body.time !== undefined) {
        const next = this.instant(body.date, body.time, zone);
        if (next.getTime() !== row.scheduledAt.getTime()) {
          data.scheduledAt = next;
          data.remindedAt = remindedFromStart(next, zone, new Date());
          rescheduledTo = body.date;
        }
      }
      await tx.oneOnOne.update({ where: { id }, data });
      if (body.status === 'cancelled') {
        const { date } = utcToZoned(row.scheduledAt, zone);
        // That a past one did not take place is a correction, not news.
        if (date >= view.today) await this.notify(tx, row, me, 'cancelled', date);
      } else if (rescheduledTo) {
        await this.notify(tx, row, me, 'rescheduled', rescheduledTo);
      }
      return this.reread(tx, me, id);
    });
  }

  /** A new time or length, or the end, for this meeting and all later ones of its series. */
  private async updateFollowing(
    tx: TenantTx,
    view: View,
    row: Row,
    { status, date, time, durationMinutes, ...notes }: UpdateOneOnOneRequest,
  ): Promise<void> {
    const { id, seriesId, seriesDate, scheduledAt } = row;
    if (!seriesId || !seriesDate) {
      throw invalid('mode', 'not_recurring', 'The meeting does not repeat');
    }
    if (Object.keys(notes).length > 0 || (status && status !== 'cancelled')) {
      throw invalid('mode', 'following_time_only', 'Only the time changes for later meetings too');
    }
    if (statusOf(row, view) !== 'scheduled') {
      throw conflict('held', 'The meeting is over; change the next one');
    }
    const now = new Date();
    const meeting = { id, seriesId, seriesDate, scheduledAt };
    const current = utcToZoned(scheduledAt, view.zone);
    if (status === 'cancelled') {
      await endFollowing(tx, meeting, now);
      await this.notify(tx, row, view.me, 'cancelled', current.date);
      return;
    }
    const startsAt = date && time ? this.instant(date, time, view.zone) : scheduledAt;
    const moved = date !== undefined && startsAt.getTime() !== scheduledAt.getTime();
    if (!moved && durationMinutes === undefined) return;
    if (moved && date < view.today) {
      // Every later meeting would move back too and count as held.
      throw invalid('date', 'series_in_past', 'A series cannot move to a day that has passed');
    }
    await moveFollowing(
      tx,
      meeting,
      {
        ...(moved
          ? {
              move: {
                startsAt,
                // a new day: the series goes on from there, wherever this one had been moved to on its own
                days: date === current.date ? 0 : daysBetween(dateOut(seriesDate), date),
              },
            }
          : {}),
        ...(moved && time !== current.time ? { time } : {}),
        ...(durationMinutes !== undefined ? { durationMinutes } : {}),
      },
      view.zone,
      now,
    );
    if (moved) await this.notify(tx, row, view.me, 'rescheduled', date);
  }

  addActionItem(
    actor: RequestAuth,
    id: string,
    body: CreateActionItemRequest,
  ): Promise<OneOnOneDetail> {
    return this.db.tx(async (tx) => {
      const me = await this.me(tx, actor);
      await this.find(tx, me, id);
      // One item after another (the limit), and never into a meeting that is disappearing with its series.
      await tx.$queryRaw`SELECT "id" FROM "one_on_one" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const row = await this.find(tx, me, id);
      this.assertOpen(row);
      const count = await tx.oneOnOneActionItem.count({ where: { oneOnOneId: id } });
      if (count >= MAX_ACTION_ITEMS) {
        throw invalid('title', 'too_many', 'A meeting holds at most 20 action items');
      }
      const owner = body.ownerEmployeeId ?? me;
      this.assertParticipant(row, owner);
      await tx.oneOnOneActionItem.create({
        data: {
          oneOnOneId: id,
          ownerEmployeeId: owner,
          title: body.title,
          dueDate: body.dueDate ? dateIn(body.dueDate) : null,
        },
      });
      return this.reread(tx, me, id);
    });
  }

  updateActionItem(
    actor: RequestAuth,
    id: string,
    itemId: string,
    body: UpdateActionItemRequest,
  ): Promise<OneOnOneDetail> {
    return this.db.tx(async (tx) => {
      const me = await this.me(tx, actor);
      const row = await this.find(tx, me, id);
      this.assertOpen(row);
      const item = row.actionItems.find((i) => i.id === itemId);
      if (!item) throw notFound('Action item');
      if (body.ownerEmployeeId) this.assertParticipant(row, body.ownerEmployeeId);
      await tx.oneOnOneActionItem.update({
        where: { id: itemId },
        data: {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.ownerEmployeeId !== undefined ? { ownerEmployeeId: body.ownerEmployeeId } : {}),
          ...(body.dueDate !== undefined
            ? { dueDate: body.dueDate ? dateIn(body.dueDate) : null }
            : {}),
          ...(body.done !== undefined
            ? { doneAt: body.done ? (item.doneAt ?? new Date()) : null }
            : {}),
        },
      });
      return this.reread(tx, me, id);
    });
  }

  removeActionItem(actor: RequestAuth, id: string, itemId: string): Promise<OneOnOneDetail> {
    return this.db.tx(async (tx) => {
      const me = await this.me(tx, actor);
      const row = await this.find(tx, me, id);
      this.assertOpen(row);
      if (!row.actionItems.some((i) => i.id === itemId)) throw notFound('Action item');
      await tx.oneOnOneActionItem.delete({ where: { id: itemId } });
      return this.reread(tx, me, id);
    });
  }

  // ----- hooks of the employee lifecycle (called inside their transaction) ----------------------

  /** Somebody leaves: what is ahead is cancelled and their series end; past meetings stay. */
  onEmployeeDeactivated(tx: TenantTx, employeeId: string): Promise<void> {
    return this.cancelAhead(tx, { OR: [{ managerEmployeeId: employeeId }, { employeeId }] });
  }

  /** A new manager does not inherit planned meetings of the old one (ADR 0020). */
  onManagerChanged(tx: TenantTx, employeeId: string, newManagerId: string | null): Promise<void> {
    return this.cancelAhead(tx, {
      employeeId,
      ...(newManagerId ? { managerEmployeeId: { not: newManagerId } } : {}),
    });
  }

  private async cancelAhead(tx: TenantTx, pairs: Pairs): Promise<void> {
    const now = new Date();
    await cancelAhead(tx, pairs, todayIn(await this.zone(tx), now), now);
  }

  // ----- helpers -------------------------------------------------------------------------------

  private employeeOf(tx: TenantTx, actor: RequestAuth): Promise<{ id: string } | null> {
    return tx.employee.findFirst({
      where: { userId: actor.userId, status: 'active' },
      select: { id: true },
    });
  }

  private async me(tx: TenantTx, actor: RequestAuth): Promise<string> {
    const employee = await this.employeeOf(tx, actor);
    if (!employee) throw forbidden('Only employees have 1:1 meetings');
    return employee.id;
  }

  private async zone(tx: TenantTx): Promise<string> {
    const tenant = await tx.tenant.findUnique({
      where: { id: this.context.requireTenantId() },
      select: { defaultTimezone: true },
    });
    return tenant?.defaultTimezone ?? 'UTC';
  }

  private async view(tx: TenantTx, me: string): Promise<View> {
    const zone = await this.zone(tx);
    return { me, zone, today: todayIn(zone) };
  }

  private async reread(tx: TenantTx, me: string, id: string): Promise<OneOnOneDetail> {
    return this.detail(tx, await this.view(tx, me), await this.find(tx, me, id));
  }

  private instant(date: string, time: string, zone: string): Date {
    const at = zonedToUtc(date, time, zone);
    if (!at) throw invalid('time', 'nonexistent_time', 'This time does not exist on that day');
    return at;
  }

  /** A meeting is visible to its two people only; everybody else gets 404. */
  private async find(tx: TenantTx, me: string, id: string): Promise<Row> {
    const row = await tx.oneOnOne.findFirst({
      where: { id, OR: [{ managerEmployeeId: me }, { employeeId: me }] },
      select: MEETING,
    });
    if (!row) throw notFound('Meeting');
    return row;
  }

  private assertOpen(row: Row): void {
    if (row.status === 'cancelled') throw conflict('status', 'The meeting is cancelled');
  }

  private assertParticipant(row: Row, employeeId: string): void {
    if (employeeId !== row.managerEmployeeId && employeeId !== row.employeeId) {
      throw invalid(
        'ownerEmployeeId',
        'not_participant',
        'The owner must take part in the meeting',
      );
    }
  }

  private async notify(
    tx: TenantTx,
    row: Row,
    me: string,
    action: 'scheduled' | 'rescheduled' | 'cancelled',
    date: string,
  ): Promise<void> {
    const other = row.managerEmployeeId === me ? row.employee : row.manager;
    if (!other.userId) return;
    await this.outbox.publish(tx, 'one_on_one.changed', {
      recipientUserId: other.userId,
      meetingId: row.id,
      date,
      action,
    });
  }

  private async detail(tx: TenantTx, view: View, row: Row): Promise<OneOnOneDetail> {
    const isManager = row.managerEmployeeId === view.me;
    const summary = summaryOf(row, view);
    const over = summary.status === 'cancelled' || summary.date < view.today;
    return {
      ...summary,
      manager: name(row.manager),
      employee: name(row.employee),
      agenda: row.agenda,
      sharedNotes: row.sharedNotes,
      privateNotes: isManager ? row.privateNotesManager : row.privateNotesEmployee,
      actionItems: row.actionItems.map((item) => actionItemOf(item, view.today)),
      fromBefore: over ? [] : await this.fromBefore(tx, view, row),
      canEdit: row.status !== 'cancelled',
    };
  }

  /** What earlier meetings of the same two people left open; what was ticked today stays, so it can be undone. */
  private async fromBefore(tx: TenantTx, view: View, row: Row): Promise<EarlierActionItem[]> {
    const items = await tx.oneOnOneActionItem.findMany({
      where: {
        OR: [{ doneAt: null }, { doneAt: { gte: dayStart(view) } }],
        meeting: {
          managerEmployeeId: row.managerEmployeeId,
          employeeId: row.employeeId,
          status: { not: 'cancelled' },
          scheduledAt: { lt: row.scheduledAt },
        },
      },
      select: { ...ACTION_ITEM, meeting: { select: { id: true, scheduledAt: true } } },
      orderBy: [{ meeting: { scheduledAt: 'desc' } }, { createdAt: 'asc' }, { id: 'asc' }],
      take: MAX_ITEMS_FROM_BEFORE,
    });
    return items.map(({ meeting, ...item }) => ({
      ...actionItemOf(item, view.today),
      meetingId: meeting.id,
      meetingDate: utcToZoned(meeting.scheduledAt, view.zone).date,
    }));
  }
}
