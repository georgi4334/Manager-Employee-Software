import { addDays, leavePreviewSchema, leaveTypeSchema, proratedAllowance } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { testDbUrls } from './db-urls.js';
import { errorBody, UNKNOWN, type Member } from './support/http-workspace.js';
import {
  acme,
  annual,
  annualFigures,
  asTenant,
  balance,
  body,
  dan,
  eve,
  freshWeek,
  gus,
  hr,
  mia,
  monday,
  onboard,
  request,
  setUpLeave,
  sick,
  system,
  testYear,
  today,
  unpaid,
} from './support/leave-workspace.js';

describe.skipIf(!testDbUrls())('leave over HTTP (real database)', () => {
  setUpLeave();

  describe('types, policies and settings', () => {
    it('gives every new workspace the four system types and a 20 day annual policy', async () => {
      const res = await hr.agent.get('/api/v1/leave/types');
      const types = (res.body as unknown[]).map((t) => leaveTypeSchema.parse(t));
      expect(types.map((t) => t.key).sort()).toEqual(['annual', 'parental', 'sick', 'unpaid']);
      const a = types.find((t) => t.key === 'annual')!;
      expect(a).toMatchObject({
        tracksBalance: true,
        requiresApproval: true,
        allowanceDays: 20,
        carryOverMaxDays: 5,
      });
      expect(types.find((t) => t.key === 'sick')).toMatchObject({
        isSick: true,
        requiresApproval: false,
        tracksBalance: false,
      });
    });

    it('lets HR add custom types and refuses duplicates, bad colours and sick types with a balance', async () => {
      const create = (b: object) => hr.agent.post('/api/v1/leave/types').send(b);
      const ok = await create({
        name: 'Study leave',
        tracksBalance: true,
        requiresApproval: true,
        isSick: false,
        color: 'info',
        allowanceDays: 5,
        carryOverMaxDays: 0,
      });
      expect(ok.status).toBe(201);
      expect(leaveTypeSchema.parse(ok.body)).toMatchObject({
        key: null,
        name: 'Study leave',
        allowanceDays: 5,
      });
      const dup = await create({
        name: ' study LEAVE ',
        tracksBalance: false,
        requiresApproval: true,
        isSick: false,
        color: 'info',
      });
      expect([dup.status, errorBody(dup).params]).toEqual([409, { field: 'name' }]);
      expect(
        (
          await create({
            name: 'X',
            tracksBalance: false,
            requiresApproval: true,
            isSick: false,
            color: '#fff',
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await create({
            name: 'Y',
            tracksBalance: true,
            requiresApproval: true,
            isSick: true,
            color: 'info',
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await create({
            name: 'Z',
            tracksBalance: false,
            requiresApproval: true,
            isSick: false,
            color: 'info',
            key: 'annual',
          })
        ).status,
      ).toBe(400);
    });

    it('shows employees only active types, HR all, and keeps writes to HR/Admin', async () => {
      const hidden = (
        await hr.agent.post('/api/v1/leave/types').send({
          name: 'Hidden',
          tracksBalance: false,
          requiresApproval: true,
          isSick: false,
          color: 'danger',
        })
      ).body.id as string;
      expect(
        (await hr.agent.patch(`/api/v1/leave/types/${hidden}`).send({ isActive: false })).status,
      ).toBe(200);
      const forEmployee = (await dan.agent.get('/api/v1/leave/types')).body as { id: string }[];
      const forHr = (await hr.agent.get('/api/v1/leave/types')).body as { id: string }[];
      expect(forEmployee.some((t) => t.id === hidden)).toBe(false);
      expect(forHr.some((t) => t.id === hidden)).toBe(true);
      for (const who of [dan, mia]) {
        expect(
          (
            await who.agent.post('/api/v1/leave/types').send({
              name: 'No',
              tracksBalance: false,
              requiresApproval: true,
              isSick: false,
              color: 'info',
            })
          ).status,
        ).toBe(403);
        expect(
          (await who.agent.patch(`/api/v1/leave/types/${annual}`).send({ isActive: false })).status,
        ).toBe(403);
      }
      expect((await dan.agent.get('/api/v1/leave/settings')).status).toBe(403);
    });

    it('protects what a system type means and what a used custom type means', async () => {
      const patch = (id: string, b: object) => hr.agent.patch(`/api/v1/leave/types/${id}`).send(b);
      expect((await patch(sick, { isSick: false })).status).toBe(403);
      expect((await patch(annual, { tracksBalance: false })).status).toBe(403);
      expect((await patch(annual, { name: 'Holiday' })).status).toBe(403);
      expect((await patch(sick, { requiresApproval: true })).status).toBe(200);
      expect((await patch(sick, { requiresApproval: false })).status).toBe(200);
      expect((await patch(UNKNOWN, { isActive: false })).status).toBe(404);
      expect((await patch(annual, {})).status).toBe(400);

      const custom = (
        await hr.agent.post('/api/v1/leave/types').send({
          name: 'Used',
          tracksBalance: false,
          requiresApproval: false,
          isSick: false,
          color: 'accent',
        })
      ).body.id as string;
      expect((await request(gus, custom, freshWeek(gus))).status).toBe(201);
      const flip = await patch(custom, { tracksBalance: true });
      expect([flip.status, errorBody(flip).params]).toEqual([409, { field: 'in_use' }]);
    });

    it('changes the annual allowance for people whose balance is created afterwards', async () => {
      const before = await onboard(acme, 'policyx');
      expect((await annualFigures(before)).entitled).toBe(20);
      expect(
        (
          await hr.agent
            .patch(`/api/v1/leave/types/${annual}`)
            .send({ allowanceDays: 25, carryOverMaxDays: 3 })
        ).status,
      ).toBe(200);
      const after = await onboard(acme, 'policyy');
      const figures = await annualFigures(after);
      expect(figures.entitled).toBe(25);
      expect((await annualFigures(before)).entitled).toBe(20); // frozen
      expect(
        (
          await hr.agent
            .patch(`/api/v1/leave/types/${annual}`)
            .send({ allowanceDays: 20, carryOverMaxDays: 5 })
        ).status,
      ).toBe(200);
    });

    it('settings are HR/Admin only and validated', async () => {
      const get = await hr.agent.get('/api/v1/leave/settings');
      expect(get.body).toEqual({ hideSickTypeFromTeam: false, defaultCountry: null });
      expect(
        (await hr.agent.put('/api/v1/leave/settings').send({ defaultCountry: 'BGR' })).status,
      ).toBe(400);
      expect((await hr.agent.put('/api/v1/leave/settings').send({})).status).toBe(400);
      expect(
        (await dan.agent.put('/api/v1/leave/settings').send({ hideSickTypeFromTeam: true })).status,
      ).toBe(403);
      const set = await hr.agent.put('/api/v1/leave/settings').send({ defaultCountry: 'bg' });
      expect(set.body).toEqual({ hideSickTypeFromTeam: false, defaultCountry: 'BG' });
      expect(
        (await hr.agent.put('/api/v1/leave/settings').send({ defaultCountry: null })).body
          .defaultCountry,
      ).toBeNull();
    });
  });

  describe('holidays', () => {
    it('lists built-in national days of a country and custom days, and defaults to the own country', async () => {
      const de = (await dan.agent.get('/api/v1/leave/holidays?year=2026&country=DE')).body as {
        date: string;
        key: string | null;
      }[];
      expect(de.find((h) => h.key === 'DE.easter_monday')?.date).toBe('2026-04-06');
      expect(de.find((h) => h.key === 'DE.unity_day')?.date).toBe('2026-10-03');
      expect((await dan.agent.get('/api/v1/leave/holidays?year=2026')).body).toEqual([]); // no country known
      await hr.agent.put('/api/v1/leave/settings').send({ defaultCountry: 'BG' });
      const bg = (await dan.agent.get('/api/v1/leave/holidays?year=2026')).body as {
        key: string | null;
      }[];
      expect(bg.some((h) => h.key === 'BG.liberation_day')).toBe(true);
      await hr.agent.put('/api/v1/leave/settings').send({ defaultCountry: null });
      expect((await dan.agent.get('/api/v1/leave/holidays?year=1999&country=DE')).status).toBe(400);
      expect((await dan.agent.get('/api/v1/leave/holidays')).status).toBe(400);
    });

    it('lets HR add and remove company days, once per date and country', async () => {
      const add = (b: object) => hr.agent.post('/api/v1/leave/holidays').send(b);
      const day = monday(30);
      const created = await add({ date: day, name: 'Company day', country: null, halfDay: false });
      expect(created.status).toBe(201);
      const dup = await add({ date: day, name: 'Again' });
      expect([dup.status, errorBody(dup).params]).toEqual([409, { field: 'date' }]);
      expect((await add({ date: day, name: 'Only DE', country: 'DE' })).status).toBe(201); // other country: fine
      expect((await add({ date: '2026-02-30', name: 'Bad' })).status).toBe(400);
      expect(
        (await dan.agent.post('/api/v1/leave/holidays').send({ date: day, name: 'No' })).status,
      ).toBe(403);
      const year = Number(day.slice(0, 4));
      const listed = (await dan.agent.get(`/api/v1/leave/holidays?year=${year}&country=BG`))
        .body as { id: string | null; name: string | null }[];
      expect(listed.some((h) => h.name === 'Company day')).toBe(true);
      expect(listed.some((h) => h.name === 'Only DE')).toBe(false);
      expect((await hr.agent.delete(`/api/v1/leave/holidays/${created.body.id}`)).status).toBe(204);
      expect((await hr.agent.delete(`/api/v1/leave/holidays/${created.body.id}`)).status).toBe(404);
      expect((await dan.agent.delete(`/api/v1/leave/holidays/${UNKNOWN}`)).status).toBe(403);
    });

    it('does not count holidays as leave days, and half-day holidays as half', async () => {
      const person = await onboard(acme, 'holidayx', 'employee', { country: 'DE' });
      const w = freshWeek(person);
      const wed = addDays(w.startDate, 2);
      const thu = addDays(w.startDate, 3);
      await hr.agent
        .post('/api/v1/leave/holidays')
        .send({ date: wed, name: 'Full', country: 'DE', halfDay: false });
      await hr.agent
        .post('/api/v1/leave/holidays')
        .send({ date: thu, name: 'Half', country: 'DE', halfDay: true });
      const preview = leavePreviewSchema.parse(
        (await person.agent.post('/api/v1/leave/requests/preview').send(body(annual, w))).body,
      );
      expect(preview.days).toBe(3.5);
      expect(preview.dates.map((d) => d.date)).not.toContain(wed);
      // the same week for someone in another country counts fully
      const other = await onboard(acme, 'holidayy', 'employee', { country: 'BG' });
      expect(
        leavePreviewSchema.parse(
          (await other.agent.post('/api/v1/leave/requests/preview').send(body(annual, w))).body,
        ).days,
      ).toBe(5);
    });
  });

  describe('balances', () => {
    it('shows the own annual balance, entitled in full without a hire date', async () => {
      const person = await onboard(acme, 'balx');
      const f = await annualFigures(person);
      expect(f).toMatchObject({
        entitled: 20,
        carriedOver: 0,
        adjustment: 0,
        used: 0,
        pending: 0,
        remaining: 20,
      });
    });

    it('prorates the entitlement in the hire year', async () => {
      const year = Number(today.slice(0, 4));
      const hired = `${year}-07-02`;
      const person = await onboard(acme, 'balprorate', 'employee', { hireDate: hired });
      expect((await annualFigures(person, undefined, year)).entitled).toBe(
        proratedAllowance(20, hired, year),
      );
      expect(proratedAllowance(20, hired, year)).toBe(10);
    });

    it('lets managers see their people, HR everybody, and nobody else', async () => {
      expect((await balance(mia, dan.employeeId)).status).toBe(200); // direct report
      expect((await balance(mia, eve.employeeId)).status).toBe(200); // below, scope "team"
      const gusRes = await balance(mia, gus.employeeId);
      expect([gusRes.status, errorBody(gusRes).code]).toEqual([403, 'FORBIDDEN']);
      expect((await balance(hr, gus.employeeId)).status).toBe(200);
      expect((await balance(dan, eve.employeeId)).status).toBe(403);
      expect((await balance(dan, dan.employeeId)).status).toBe(200);
      expect((await balance(dan, UNKNOWN)).status).toBe(404);
      expect((await dan.agent.get('/api/v1/leave/balances?employeeId=nope')).status).toBe(400);
      expect((await dan.agent.get('/api/v1/leave/balances?year=1999')).status).toBe(400);
    });

    it('adjusts a balance, audited, within limits', async () => {
      const person = await onboard(acme, 'baladj');
      const adjust = (who: Member, b: object) =>
        who.agent.post('/api/v1/leave/balances/adjustments').send(b);
      const year = testYear;
      const base = { employeeId: person.employeeId, leaveTypeId: annual, year, delta: 2.5 };
      const ok = await adjust(hr, base);
      expect(ok.status).toBe(201);
      expect(ok.body).toMatchObject({ adjustment: 2.5, remaining: 22.5 });
      expect((await annualFigures(person)).remaining).toBe(22.5);
      const log = await system.auditLog.findFirstOrThrow({
        where: { action: 'leave.balance_adjusted', entityId: person.employeeId },
      });
      expect(log.after).toEqual({ leaveTypeId: annual, year, delta: 2.5 });

      for (const [label, b, status] of [
        ['zero', { ...base, delta: 0 }, 400],
        ['quarter day', { ...base, delta: 0.25 }, 400],
        ['too large', { ...base, delta: 61 }, 400],
        ['below zero', { ...base, delta: -60 }, 400],
        ['unknown employee', { ...base, employeeId: UNKNOWN }, 404],
        ['a type without balance', { ...base, leaveTypeId: unpaid }, 400],
      ] as const) {
        expect((await adjust(hr, b)).status, label).toBe(status);
      }
      for (const who of [dan, mia]) expect((await adjust(who, base)).status).toBe(403);
      expect((await annualFigures(person)).adjustment).toBe(2.5);
    });

    it('carries unused days into the next year, capped by the policy', async () => {
      const person = await onboard(acme, 'carryx');
      const year = Number(today.slice(0, 4));
      // last year: 20 entitled, 12 used (approved days stored directly) -> 8 left, cap 5
      await asTenant(acme.tenantId, async (tx) => {
        await tx.leaveBalance.create({
          data: {
            employeeId: person.employeeId,
            leaveTypeId: annual,
            year: year - 1,
            entitled: 20,
          },
        });
        const r = await tx.leaveRequest.create({
          data: {
            employeeId: person.employeeId,
            leaveTypeId: annual,
            status: 'approved',
            days: 12,
            startDate: new Date(`${year - 1}-03-02T00:00:00Z`),
            endDate: new Date(`${year - 1}-03-17T00:00:00Z`),
          },
        });
        await tx.leaveRequestDay.createMany({
          data: Array.from({ length: 12 }, (_, i) => ({
            requestId: r.id,
            day: new Date(Date.UTC(year - 1, 5, 1 + i)),
            fraction: 1,
          })),
        });
      });
      const f = await annualFigures(person, undefined, year);
      expect(f).toMatchObject({ entitled: 20, carriedOver: 5, remaining: 25 });
    });
  });
});
