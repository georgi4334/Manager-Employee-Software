import { Injectable } from '@nestjs/common';
import {
  addDays,
  countDay,
  eachDay,
  isWeekend,
  plannedDay,
  scheduledMinutes,
  scheduleIndex,
  teamWeekRange,
  weekStartOf,
  type DateString,
  type DayPart,
  type PlannedDay,
  type PlannedDayRequest,
  type TeamWeek,
  type TeamWeekQuery,
  type UsualWeekRequest,
  type WorkPlace,
  type WorkSchedule,
} from '@intime/contracts';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import { AuthorizationService } from '../../common/auth/authorization.service.js';
import { forbidden, invalid, notFound } from '../../common/errors/app-errors.js';
import { dateIn, dateOut } from '../../infrastructure/prisma/db-values.js';
import { TenantContext, type TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../../infrastructure/tenancy/tenant-db.service.js';
import { workspaceToday } from '../../infrastructure/tenancy/workspace-today.js';
import { LeaveSettingsService } from '../leave/leave-settings.service.js';
import { SchedulesService } from '../schedules/schedules.service.js';

const PERSON = {
  id: true,
  firstName: true,
  lastName: true,
  managerId: true,
  country: true,
  hireDate: true,
  terminationDate: true,
} as const;

interface Person {
  id: string;
  firstName: string;
  lastName: string;
  managerId: string | null;
  country: string | null;
  hireDate: Date | null;
  terminationDate: Date | null;
}

interface PlanOfDay extends PlannedDay {
  date: DateString;
  changed: boolean;
}

interface Plan {
  days: PlanOfDay[];
  usual: (WorkPlace | null)[];
  schedules: WorkSchedule[];
}

const placeOf = (stored: string | undefined): WorkPlace | null =>
  stored === undefined || stored === 'none' ? null : (stored as WorkPlace);

/**
 * Who is in, who is away (docs/adr/0056-who-is-in.md). Leave, holidays and working hours are read for everybody in
 * sight, but only the answer of `plannedDay` leaves this service: "away", never why.
 */
@Injectable()
export class TeamWeekService {
  constructor(
    private readonly db: TenantDb,
    private readonly context: TenantContext,
    private readonly authz: AuthorizationService,
    private readonly leave: LeaveSettingsService,
    private readonly schedules: SchedulesService,
  ) {}

  week(actor: RequestAuth, query: TeamWeekQuery): Promise<TeamWeek> {
    if (!actor.permissions['attendance.record'] && !actor.permissions['attendance.view']) {
      throw forbidden('Not allowed: attendance.record or attendance.view');
    }
    return this.db.tx(async (tx) => {
      await this.assertOn(tx);
      const today = await workspaceToday(tx, this.context);
      const from = query.from ?? weekStartOf(today);
      const range = teamWeekRange(today);
      if (from < range.from || from > range.to) {
        throw invalid('from', 'out_of_range', 'Only this week and the next four can be seen');
      }
      const me = await this.own(tx, actor);
      const people = await this.visible(tx, actor, me);
      const plans = await this.plans(tx, me ? [me, ...people] : people, from);
      const mine = me ? plans.get(me.id)! : null;

      // A weekend day is there only when somebody works then.
      const works = (date: DateString) =>
        [...plans.values()].some((p) => p.days.some((d) => d.date === date && d.state !== 'away'));
      const days = eachDay(from, addDays(from, 6)).filter((d) => !isWeekend(d) || works(d));
      const shown = (plan: Plan) => plan.days.filter((d) => days.includes(d.date));

      return {
        from,
        today,
        days,
        me: mine && {
          days: shown(mine),
          usual: mine.usual,
          works: eachDay(from, addDays(from, 6)).map(
            (d) => scheduledMinutes(mine.schedules, d) > 0,
          ),
          canPlan: Boolean(actor.permissions['attendance.record']),
        },
        items: people.slice(query.skip, query.skip + query.take).map((person) => ({
          employee: { id: person.id, firstName: person.firstName, lastName: person.lastName },
          // `changed` is the person's own business
          days: shown(plans.get(person.id)!).map(({ date, state, half }) => ({
            date,
            state,
            half,
          })),
        })),
        total: people.length,
        skip: query.skip,
        take: query.take,
        counts: days.map((date) =>
          countDay(
            date,
            people.map((p) => plans.get(p.id)!.days.find((d) => d.date === date)!.state),
          ),
        ),
      };
    });
  }

  setUsual(actor: RequestAuth, body: UsualWeekRequest): Promise<void> {
    return this.db.tx(async (tx) => {
      const { id: employeeId } = await this.planner(tx, actor);
      const tenantId = this.context.requireTenantId();
      const places = body.places.map((place) => place ?? 'none');
      await tx.usualWeek.upsert({
        where: { tenantId_employeeId: { tenantId, employeeId } },
        // with the tenant id it is one statement (ON CONFLICT), so two at once never clash
        create: { tenantId, employeeId, places },
        update: { places },
      });
    });
  }

  setDay(actor: RequestAuth, date: DateString, body: PlannedDayRequest): Promise<void> {
    return this.db.tx(async (tx) => {
      const { id: employeeId } = await this.planner(tx, actor);
      const range = teamWeekRange(await workspaceToday(tx, this.context));
      if (date < range.from || date > range.to) {
        throw invalid('date', 'out_of_range', 'Only this week and the next four can be planned');
      }
      const day = dateIn(date);
      const usual = await tx.usualWeek.findFirst({
        where: { employeeId },
        select: { places: true },
      });
      // The same as usual is no change.
      if (body.place === null || body.place === placeOf(usual?.places[scheduleIndex(date)])) {
        await tx.plannedDay.deleteMany({ where: { employeeId, day } });
        return;
      }
      const tenantId = this.context.requireTenantId();
      await tx.plannedDay.upsert({
        where: { tenantId_employeeId_day: { tenantId, employeeId, day } },
        create: { tenantId, employeeId, day, place: body.place },
        update: { place: body.place },
      });
    });
  }

  /** Off = there is no such page (ADR 0056). */
  private async assertOn(tx: TenantTx): Promise<void> {
    const tenant = await tx.tenant.findUniqueOrThrow({
      where: { id: this.context.requireTenantId() },
      select: { teamWeekEnabled: true },
    });
    if (!tenant.teamWeekEnabled) throw notFound('Team week');
  }

  private own(tx: TenantTx, actor: RequestAuth): Promise<Person | null> {
    return tx.employee.findFirst({
      where: { userId: actor.userId, status: 'active' },
      select: PERSON,
    });
  }

  private async planner(tx: TenantTx, actor: RequestAuth): Promise<Person> {
    await this.assertOn(tx);
    const me = await this.own(tx, actor);
    if (!me) throw notFound('Employee record');
    return me;
  }

  /** My manager, the people with the same manager, my reports, and whoever `attendance.view` covers; by name, without me. */
  private async visible(tx: TenantTx, actor: RequestAuth, me: Person | null): Promise<Person[]> {
    const people = await tx.employee.findMany({
      where: { status: 'active', ...(me ? { id: { not: me.id } } : {}) },
      select: PERSON,
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }, { id: 'asc' }],
    });
    const covered = await this.authz.allowedEmployees(
      actor,
      'attendance.view',
      people.map((p) => p.id),
    );
    const inTeam = (p: Person) =>
      me !== null &&
      (p.managerId === me.id ||
        (me.managerId !== null && (p.id === me.managerId || p.managerId === me.managerId)));
    return people.filter((p) => covered.has(p.id) || inTeam(p));
  }

  /** The seven days of everybody at once, one query per source. */
  private async plans(
    tx: TenantTx,
    people: readonly Person[],
    from: DateString,
  ): Promise<Map<string, Plan>> {
    const to = addDays(from, 6);
    const week = eachDay(from, to);
    const ids = people.map((p) => p.id);
    const within = { gte: dateIn(from), lte: dateIn(to) };
    const usual = new Map(
      (await tx.usualWeek.findMany({ where: { employeeId: { in: ids } } })).map((u) => [
        u.employeeId,
        u.places,
      ]),
    );
    const changed = new Map(
      (await tx.plannedDay.findMany({ where: { employeeId: { in: ids }, day: within } })).map(
        (d) => [`${d.employeeId} ${dateOut(d.day)}`, d.place],
      ),
    );
    const schedules = await this.schedules.forEmployees(tx, ids);
    const leave = await this.leaveParts(tx, ids, from, to);
    const holidays = await this.holidayParts(tx, people, from, to);

    return new Map(
      people.map((person) => {
        const own = schedules.get(person.id) ?? [];
        const places = week.map((_, i) => placeOf(usual.get(person.id)?.[i]));
        const days = week.map((date, i) => {
          const change = placeOf(changed.get(`${person.id} ${date}`));
          const employed =
            (!person.hireDate || dateOut(person.hireDate) <= date) &&
            (!person.terminationDate || date <= dateOut(person.terminationDate));
          return {
            date,
            changed: change !== null && change !== places[i],
            ...plannedDay({
              works: employed && scheduledMinutes(own, date) > 0,
              leave: leave.get(`${person.id} ${date}`) ?? 'none',
              holiday: holidays.get(person.country)?.get(date) ?? 'none',
              changed: change,
              usual: places[i] ?? null,
            }),
          };
        });
        return [person.id, { days, usual: places, schedules: own }];
      }),
    );
  }

  /**
   * Approved leave by person and day. A day inside a request without a counted day (a weekend, ADR 0008) is a full one:
   * somebody who works on Saturdays is away on that Saturday too.
   */
  private async leaveParts(
    tx: TenantTx,
    employeeIds: string[],
    from: DateString,
    to: DateString,
  ): Promise<Map<string, DayPart>> {
    const requests = await tx.leaveRequest.findMany({
      where: {
        employeeId: { in: employeeIds },
        status: 'approved',
        startDate: { lte: dateIn(to) },
        endDate: { gte: dateIn(from) },
      },
      select: {
        employeeId: true,
        startDate: true,
        endDate: true,
        daysList: { select: { day: true, fraction: true } },
      },
    });
    const parts = new Map<string, DayPart>();
    for (const request of requests) {
      const halves = new Set(
        request.daysList.filter((d) => Number(d.fraction) < 1).map((d) => dateOut(d.day)),
      );
      for (const date of eachDay(dateOut(request.startDate), dateOut(request.endDate))) {
        if (date < from || date > to) continue;
        const key = `${request.employeeId} ${date}`;
        // two halves of one day are a whole one
        parts.set(key, halves.has(date) && !parts.has(key) ? 'half' : 'full');
      }
    }
    return parts;
  }

  /** The holidays of every country somebody here belongs to; without one, the workspace's default (ADR 0008). */
  private async holidayParts(
    tx: TenantTx,
    people: readonly Person[],
    from: DateString,
    to: DateString,
  ): Promise<Map<string | null, Map<DateString, DayPart>>> {
    const result = new Map<string | null, Map<DateString, DayPart>>();
    const { defaultCountry } = await this.leave.settings(tx);
    for (const country of new Set(people.map((p) => p.country))) {
      const days = await this.leave.holidayMap(tx, country ?? defaultCountry, from, to);
      result.set(
        country,
        new Map(
          [...days].map(([date, h]): [string, DayPart] => [date, h.halfDay ? 'half' : 'full']),
        ),
      );
    }
    return result;
  }
}
