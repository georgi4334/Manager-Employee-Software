import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  addDays,
  eachDay,
  personalDataExportSchema,
  teamWeekSchema,
  todayIn,
  weekStartOf,
  type TeamWeek,
} from '@intime/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SystemPrismaService } from '../src/infrastructure/prisma/system-prisma.service.js';
import { TenantContext, type TenantTx } from '../src/infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../src/infrastructure/tenancy/tenant-db.service.js';
import { RemindersService } from '../src/modules/notifications/delivery/reminders.service.js';
import { seedDemoTeamWeek } from '../src/modules/tenants/demo-seed.team-week.js';
import { testDbUrls } from './db-urls.js';
import { createTestApp, testEnv } from './helpers.js';
import {
  errorBody,
  httpWorkspaceHelpers,
  type Member,
  type Person,
  type Workspace,
} from './support/http-workspace.js';

const urls = testDbUrls();
const api = '/api/v1/team-week';
const at = (date: string) => new Date(`${date}T00:00:00Z`);

describe.skipIf(!urls)('who is in, who is away over HTTP (real database)', () => {
  const env = testEnv({
    DATABASE_URL: urls?.app,
    SYSTEM_DATABASE_URL: urls?.system,
    TRUST_PROXY: 'true',
  });
  let app: NestExpressApplication;
  let system: SystemPrismaService;
  const { workspace, onboard, member } = httpWorkspaceHelpers(() => app);

  let acme: Workspace;
  let globex: Workspace;
  let hr: Person;
  let bea: Person; // mia's manager
  let mia: Person; // manager of dan and eve
  let dan: Person;
  let eve: Person; // dan's teammate
  let ron: Person; // another manager, reports to bea like mia
  let gus: Person; // ron's report: no teammate of dan
  let zoe: Person; // somebody in globex

  const today = todayIn('Europe/Sofia');
  const thisWeek = weekStartOf(today);
  const week = (n: number) => addDays(thisWeek, 7 * n);

  const turn = async (ws: Workspace, teamWeek: boolean) => {
    const res = await ws.admin.agent.put('/api/v1/settings/workspace').send({ teamWeek });
    expect(res.status).toBe(200);
  };
  const get = (who: Member, query = {}) => who.agent.get(api).query(query);
  const read = async (who: Member, query = {}): Promise<TeamWeek> => {
    const res = await get(who, query);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return teamWeekSchema.strict().parse(res.body);
  };
  const names = (w: TeamWeek) => w.items.map((i) => i.employee.firstName);
  const statesOf = (w: TeamWeek, who: Person) =>
    w.items.find((i) => i.employee.id === who.employeeId)!.days.map((d) => d.state);
  const setUsual = (who: Member, places: unknown[]) =>
    who.agent.put(`${api}/usual`).send({ places });
  const setDay = (who: Member, date: string, place: unknown) =>
    who.agent.put(`${api}/days/${date}`).send({ place });
  const usual = (place: string | null) => [place, place, place, place, place, null, null];
  const asTenant = <T>(tenantId: string, run: (tx: TenantTx) => Promise<T>) =>
    app.get(TenantContext).run(tenantId, () => app.get(TenantDb).tx(run));
  const giveLeave = async (
    who: Person,
    typeKey: string,
    from: string,
    to: string,
    { status = 'approved', half = false, tenantId = acme.tenantId } = {},
  ) => {
    const type = await system.leaveType.findFirstOrThrow({ where: { tenantId, key: typeKey } });
    const counted = eachDay(from, to).filter((d) => ![0, 6].includes(at(d).getUTCDay()));
    const row = await system.leaveRequest.create({
      data: {
        tenantId,
        employeeId: who.employeeId,
        leaveTypeId: type.id,
        startDate: at(from),
        endDate: at(to),
        halfDayStart: half,
        days: half ? 0.5 : counted.length,
        status,
      },
    });
    await system.leaveRequestDay.createMany({
      data: counted.map((d) => ({
        tenantId,
        requestId: row.id,
        day: at(d),
        fraction: half ? 0.5 : 1,
      })),
    });
  };

  beforeAll(async () => {
    app = await createTestApp({ env });
    system = app.get(SystemPrismaService);
    acme = await workspace('acme');
    globex = await workspace('globex');
    hr = await onboard(acme, 'hrx', 'hr');
    bea = await onboard(acme, 'bea', 'manager');
    mia = await onboard(acme, 'mia', 'manager');
    ron = await onboard(acme, 'ron', 'manager');
    dan = await onboard(acme, 'dan');
    eve = await onboard(acme, 'eve');
    gus = await onboard(acme, 'gus');
    zoe = await onboard(globex, 'zoe');
    for (const [who, manager] of [
      [mia, bea],
      [ron, bea],
      [dan, mia],
      [eve, mia],
      [gus, ron],
    ] as const) {
      const res = await acme.admin.agent
        .put(`/api/v1/org/employees/${who.employeeId}/assignment`)
        .send({ managerId: manager.employeeId, departmentId: null });
      expect(res.status).toBe(204);
    }
  });

  afterAll(async () => {
    await system.tenant.deleteMany();
    await app.close();
  });

  describe('the switch', () => {
    it('is off at the start: every route is 404, for everybody', async () => {
      for (const who of [dan, mia, hr, acme.admin]) expect((await get(who)).status).toBe(404);
      expect((await setUsual(dan, usual('office'))).status).toBe(404);
      expect((await setDay(dan, week(1), 'office')).status).toBe(404);
      expect(await system.usualWeek.count()).toBe(0);
      expect(await system.plannedDay.count()).toBe(0);
    });

    it('opens one workspace only', async () => {
      await turn(acme, true);
      expect((await get(dan)).status).toBe(200);
      expect((await get(zoe)).status).toBe(404);
      await turn(globex, true);
    });
  });

  describe('who sees whom', () => {
    it('an employee sees the manager and the people with the same manager', async () => {
      const w = await read(dan);
      expect(names(w)).toEqual(['eve', 'mia']);
      expect(w.total).toBe(2);
      expect(w.me?.canPlan).toBe(true);
    });

    it('a manager sees the own manager, other reports of that one, and the own team', async () => {
      // ron reports to bea like mia; gus reports to ron and is nobody of mia's
      expect(names(await read(mia))).toEqual(['bea', 'dan', 'eve', 'ron']);
      // bea also sees the reports of her reports (attendance.view at team)
      expect(names(await read(bea))).toEqual(['dan', 'eve', 'gus', 'mia', 'ron']);
    });

    it('HR and Admin see everybody, a page at a time; the counts are about all', async () => {
      const w = await read(hr, { take: 2, skip: 2 });
      expect(names(w)).toEqual(['dan', 'eve']);
      expect(w).toMatchObject({ total: 7, skip: 2, take: 2 });
      const { office, remote, field, away, unset } = w.counts[0]!;
      expect(office + remote + field + away + unset).toBe(7);
      expect((await read(acme.admin)).total).toBe(7);
    });

    it('somebody without manager and reports sees nobody', async () => {
      expect(await read(zoe)).toMatchObject({ items: [], total: 0 });
    });

    it('an account without an employee record sees who its permissions cover, and plans nothing', async () => {
      const guest = await member(acme, 'guest@acme.eu');
      expect(await read(guest)).toMatchObject({ me: null, total: 0 });
      expect((await setUsual(guest, usual('office'))).status).toBe(404);
      expect((await setDay(guest, week(1), 'office')).status).toBe(404);
    });

    it('needs attendance.record or attendance.view', async () => {
      const plain = await member(acme, 'plain@acme.eu');
      const role = await acme.admin.agent.post('/api/v1/roles').send({
        name: 'Directory only',
        description: '',
        grants: [{ code: 'employee.view_directory', scope: 'all' }],
      });
      expect(role.status, JSON.stringify(role.body)).toBe(201);
      const set = await acme.admin.agent
        .put(`/api/v1/users/${plain.id}/roles`)
        .send({ roleIds: [role.body.id] });
      expect(set.status).toBe(200);
      expect((await get(plain)).status).toBe(403);
      expect((await setUsual(plain, usual('office'))).status).toBe(403);
      expect((await setDay(plain, week(1), 'office')).status).toBe(403);
    });
  });

  describe('planning', () => {
    it('the usual week repeats, and a changed day is for that date only', async () => {
      const places = ['office', 'remote', 'remote', null, 'field', null, null];
      expect((await setUsual(dan, places)).status).toBe(204);
      expect((await setDay(dan, week(1), 'remote')).status).toBe(204);
      const one = await read(dan, { from: week(1) });
      expect(one.days).toEqual(eachDay(week(1), addDays(week(1), 4)));
      expect(one.me?.usual).toEqual(places);
      expect(one.me?.works).toEqual([true, true, true, true, true, false, false]);
      expect(one.me?.days.map((d) => [d.state, d.changed])).toEqual([
        ['remote', true],
        ['remote', false],
        ['remote', false],
        ['unset', false],
        ['field', false],
      ]);
      const two = await read(dan, { from: week(2) });
      expect(two.me?.days[0]).toMatchObject({ state: 'office', changed: false });
      // the teammate sees the place, not that it was changed
      const seen = (await read(eve, { from: week(1) })).items.find(
        (i) => i.employee.id === dan.employeeId,
      );
      expect(seen?.days[0]).toEqual({ date: week(1), state: 'remote', half: false });
    });

    it('a day goes back to usual with null, and the same place as usual is no change', async () => {
      const stored = () =>
        system.plannedDay.count({ where: { employeeId: dan.employeeId, day: at(week(1)) } });
      expect(await stored()).toBe(1);
      expect((await setDay(dan, week(1), 'office')).status).toBe(204);
      expect(await stored()).toBe(0);
      await setDay(dan, week(1), 'field');
      await setDay(dan, week(1), 'remote');
      expect(await stored()).toBe(1);
      expect((await setDay(dan, week(1), null)).status).toBe(204);
      expect(await stored()).toBe(0);
    });

    it('two at once leave one row', async () => {
      const results = await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          i % 2 ? setUsual(ron, usual('office')) : setDay(ron, week(3), i % 4 ? 'remote' : 'field'),
        ),
      );
      expect(results.map((r) => r.status)).toEqual(Array(6).fill(204));
      expect(await system.usualWeek.count({ where: { employeeId: ron.employeeId } })).toBe(1);
      expect(await system.plannedDay.count({ where: { employeeId: ron.employeeId } })).toBe(1);
    });

    it('goes from this Monday to the Sunday four weeks later, for reading and planning', async () => {
      const last = addDays(week(4), 6);
      expect((await setDay(eve, thisWeek, 'office')).status).toBe(204);
      expect((await setDay(eve, last, 'office')).status).toBe(204);
      expect((await get(eve, { from: week(4) })).status).toBe(200);
      const refused = [
        await setDay(eve, addDays(thisWeek, -1), 'office'),
        await setDay(eve, addDays(last, 1), 'office'),
        await get(eve, { from: week(-1) }),
        await get(eve, { from: week(5) }),
      ];
      for (const res of refused) {
        expect(res.status).toBe(400);
        expect(errorBody(res).details?.[0]?.code).toBe('out_of_range');
      }
    });

    it('refuses anything else, and there is no way to plan for somebody else', async () => {
      expect((await setDay(dan, week(1), 'away')).status).toBe(400);
      expect((await setDay(dan, '2027-02-31', 'office')).status).toBe(400);
      expect((await setUsual(dan, ['office'])).status).toBe(400);
      expect((await get(dan, { from: addDays(week(1), 1) })).status).toBe(400);
      expect((await get(dan, { employeeId: gus.employeeId })).status).toBe(400);
      const other = await mia.agent
        .put(`${api}/usual`)
        .send({ places: usual('office'), employeeId: dan.employeeId });
      expect(other.status).toBe(400);
    });
  });

  describe('away is one word', () => {
    const wed = () => addDays(week(1), 2);

    it('sick leave, annual leave, holidays and free days look exactly the same', async () => {
      await setUsual(eve, usual('office'));
      await setUsual(mia, usual('office'));
      await giveLeave(eve, 'sick', week(1), week(1));
      await giveLeave(eve, 'annual', addDays(week(1), 1), addDays(week(1), 1));
      await system.workSchedule.create({
        data: {
          tenantId: acme.tenantId,
          employeeId: eve.employeeId,
          validFrom: at(week(1)),
          minutes: [480, 480, 480, 0, 480, 0, 0],
        },
      });
      await system.holiday.create({
        data: { tenantId: acme.tenantId, date: at(wed()), name: 'Founders', country: null },
      });
      const res = await get(dan, { from: week(1) });
      const w = teamWeekSchema.parse(res.body);
      const days = w.items.find((i) => i.employee.id === eve.employeeId)!.days;
      expect(days.map(({ state, half }) => [state, half])).toEqual([
        ['away', false],
        ['away', false],
        ['away', false],
        ['away', false],
        ['office', false],
      ]);
      // nothing in the whole answer says why
      expect(JSON.stringify(res.body)).not.toMatch(/sick|annual|leave|holiday|founders|minutes/i);
      expect(Object.keys(days[0]!).sort()).toEqual(['date', 'half', 'state']);
      expect(w.counts[0]).toMatchObject({ away: 1, office: 1 });
      // HR is told no more than that either
      expect(statesOf(await read(hr, { from: week(1) }), eve)[0]).toBe('away');
    });

    it('a half day keeps the place; waiting and cancelled leave does not show', async () => {
      await giveLeave(eve, 'annual', week(2), week(2), { half: true });
      await giveLeave(eve, 'annual', addDays(week(2), 1), addDays(week(2), 1), {
        status: 'pending',
      });
      await giveLeave(eve, 'annual', addDays(week(2), 2), addDays(week(2), 2), {
        status: 'cancelled',
      });
      const w = await read(dan, { from: week(2) });
      const days = w.items.find((i) => i.employee.id === eve.employeeId)!.days;
      expect(days.slice(0, 3).map(({ state, half }) => [state, half])).toEqual([
        ['office', true],
        ['office', false],
        ['office', false],
      ]);
    });

    it('a weekend day appears only when somebody works then, and leave covers it', async () => {
      await system.workSchedule.create({
        data: {
          tenantId: acme.tenantId,
          employeeId: eve.employeeId,
          validFrom: at(week(3)),
          minutes: [0, 480, 480, 480, 480, 480, 0],
        },
      });
      const saturday = addDays(week(3), 5);
      const w = await read(dan, { from: week(3) });
      expect(w.days).toEqual(eachDay(week(3), saturday));
      expect(statesOf(w, eve)).toEqual(['away', 'office', 'office', 'office', 'office', 'unset']);
      expect(w.me?.days.at(-1)).toMatchObject({ date: saturday, state: 'away' });
      // leave from Friday to Monday has no counted day on Saturday, but the person is away
      await giveLeave(eve, 'annual', addDays(week(3), 4), addDays(week(3), 7));
      const after = await read(dan, { from: week(3) });
      expect(after.days).toHaveLength(5);
      expect(statesOf(after, eve).at(-1)).toBe('away');
    });

    it('somebody who has not started yet is away', async () => {
      await system.employee.update({
        where: { id: gus.employeeId },
        data: { hireDate: at(addDays(week(4), 1)) },
      });
      const states = statesOf(await read(ron, { from: week(4) }), gus);
      expect(states.slice(0, 2)).toEqual(['away', 'unset']);
    });
  });

  describe('other workspaces', () => {
    it('never see or touch these rows', async () => {
      const before = await system.usualWeek.count({ where: { tenantId: acme.tenantId } });
      expect(before).toBeGreaterThan(0);
      expect((await read(globex.admin)).items.map((i) => i.employee.firstName)).toEqual(['zoe']);
      await asTenant(globex.tenantId, async (tx) => {
        expect(await tx.usualWeek.count()).toBe(0);
        expect(await tx.plannedDay.count()).toBe(0);
        expect((await tx.usualWeek.updateMany({ data: { places: [] } })).count).toBe(0);
        expect((await tx.usualWeek.deleteMany()).count).toBe(0);
        expect((await tx.plannedDay.deleteMany()).count).toBe(0);
      });
      await expect(
        asTenant(globex.tenantId, (tx) =>
          tx.plannedDay.create({
            data: {
              tenantId: acme.tenantId,
              employeeId: dan.employeeId,
              day: at(week(1)),
              place: 'office',
            },
          }),
        ),
      ).rejects.toThrow();
      expect(await system.usualWeek.count({ where: { tenantId: acme.tenantId } })).toBe(before);
    });

    it('the database refuses what the API refuses', async () => {
      const row = { tenantId: globex.tenantId, employeeId: zoe.employeeId };
      for (const places of [[], ['office'], Array(7).fill('away')]) {
        await expect(system.usualWeek.create({ data: { ...row, places } })).rejects.toThrow();
      }
      await expect(
        system.plannedDay.create({ data: { ...row, day: at(today), place: 'away' } }),
      ).rejects.toThrow();
    });
  });

  describe('personal data', () => {
    const rows = async (who: Person) =>
      (await system.usualWeek.count({ where: { employeeId: who.employeeId } })) +
      (await system.plannedDay.count({ where: { employeeId: who.employeeId } }));

    it('the export has the usual week and the changed days', async () => {
      await setDay(dan, week(2), 'field');
      const res = await dan.agent.get('/api/v1/privacy/export');
      expect(personalDataExportSchema.parse(res.body).workPlaces).toEqual({
        usualWeek: ['office', 'remote', 'remote', 'none', 'field', 'none', 'none'],
        changedDays: [{ date: week(2), place: 'field' }],
      });
    });

    it('the sweep deletes changed days of past weeks only', async () => {
      const sunday = addDays(thisWeek, -1);
      const add = (day: string) =>
        system.plannedDay.create({
          data: {
            tenantId: acme.tenantId,
            employeeId: dan.employeeId,
            day: at(day),
            place: 'remote',
          },
        });
      await add(sunday);
      await add(thisWeek);
      await app.get(RemindersService).run();
      const left = await system.plannedDay.findMany({
        where: { employeeId: dan.employeeId },
        orderBy: { day: 'asc' },
      });
      expect(left.map((d) => d.day)).toEqual([at(thisWeek), at(week(2))]);
    });

    it('nothing is audited and nobody is notified', async () => {
      const entities = await system.auditLog.findMany({
        where: { tenantId: acme.tenantId },
        select: { entity: true },
      });
      expect(entities.map((e) => e.entity)).not.toContain('usual_week');
      expect(entities.map((e) => e.entity)).not.toContain('planned_day');
    });

    it('a leaver disappears from the page and the plan is deleted', async () => {
      expect(await rows(dan)).toBeGreaterThan(0);
      const res = await acme.admin.agent
        .post(`/api/v1/employees/${dan.employeeId}/deactivate`)
        .send({ terminationDate: today });
      expect(res.status).toBe(200);
      expect(await rows(dan)).toBe(0);
      expect(names(await read(eve))).toEqual(['mia']);
    });

    it('erasure deletes what is left', async () => {
      await system.usualWeek.create({
        data: {
          tenantId: acme.tenantId,
          employeeId: dan.employeeId,
          places: Array<string>(7).fill('office'),
        },
      });
      const res = await hr.agent
        .post(`/api/v1/privacy/erase/${dan.employeeId}`)
        .send({ confirm: true });
      expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
      expect(await rows(dan)).toBe(0);
    });
  });

  it('the demo data switches it on and plans once, and leaves a hand-made choice alone', async () => {
    const people = await system.employee.findMany({
      where: { tenantId: globex.tenantId },
      select: { id: true },
    });
    const seed = () =>
      asTenant(globex.tenantId, (tx) =>
        seedDemoTeamWeek(tx, { tenantId: globex.tenantId, people, today }),
      );
    await turn(globex, false);
    expect(await seed()).toBe(people.length - 1);
    expect((await get(zoe)).status).toBe(200);
    await turn(globex, false);
    expect(await seed()).toBe(0);
    expect((await get(zoe)).status).toBe(404);
  });

  it('switched off again it is gone, and the plans are kept', async () => {
    await turn(acme, false);
    expect((await get(eve)).status).toBe(404);
    expect(await system.usualWeek.count({ where: { employeeId: eve.employeeId } })).toBe(1);
  });
});
