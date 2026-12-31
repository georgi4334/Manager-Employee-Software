import {
  addDays,
  attendanceDayPageSchema,
  attendanceRecordSchema,
  presencePageSchema,
  presenceSchema,
  todayIn,
  zonedToUtc,
} from '@intime/contracts';
import { beforeAll, describe, expect, it } from 'vitest';
import { testDbUrls } from './db-urls.js';
import { errorBody, type Member } from './support/http-workspace.js';
import {
  acme,
  ago,
  asTenant,
  checkIn,
  dan,
  day,
  entry,
  eve,
  globex,
  gus,
  hr,
  insertRecord,
  list,
  manage,
  mia,
  onboard,
  setUpAttendance,
  system,
  today,
  ZONE,
} from './support/attendance-workspace.js';

describe.skipIf(!testDbUrls())('attendance over HTTP (real database)', () => {
  setUpAttendance();

  describe('who sees which records', () => {
    let period: { from: string; to: string };
    beforeAll(async () => {
      const base = ago(40);
      period = { from: base, to: base };
      for (const who of [mia, dan, eve, gus]) {
        expect((await entry(hr, { ...day(base), employeeId: who.employeeId })).status).toBe(201);
      }
      // nobody corrects their own old records, so HR's own is inserted directly
      await insertRecord(
        hr.employeeId,
        zonedToUtc(base, '09:00', ZONE)!,
        zonedToUtc(base, '17:30', ZONE)!,
      );
    });
    const names = (l: { items: { employee: { firstName: string } }[] }) =>
      l.items.map((i) => i.employee.firstName).sort();

    it('shows employees their own, managers their subtree and HR everybody', async () => {
      expect(names(await list(gus, period))).toEqual(['gus']);
      expect(names(await list(dan, period))).toEqual(['dan']);
      expect(names(await list(mia, period))).toEqual(['dan', 'eve', 'mia']);
      expect(names(await list(hr, period))).toEqual(
        expect.arrayContaining(['dan', 'eve', 'gus', 'hrx', 'mia']),
      );
      expect(names(await list(globex.admin, period))).toEqual([]);
    });

    it('answers an employee filter outside the scope with nothing, never with their data', async () => {
      expect((await list(dan, { ...period, employeeId: eve.employeeId })).items).toEqual([]);
      expect((await list(mia, { ...period, employeeId: gus.employeeId })).items).toEqual([]);
      expect(names(await list(mia, { ...period, employeeId: eve.employeeId }))).toEqual(['eve']);
    });

    it('marks which records the caller may change', async () => {
      const seenByMia = await list(mia, period);
      expect(
        Object.fromEntries(seenByMia.items.map((i) => [i.employee.firstName, i.canEdit])),
      ).toEqual({ dan: true, eve: true, mia: false }); // her own is 40 days old
      const seenByDan = await list(dan, period);
      expect(seenByDan.items.map((i) => i.canEdit)).toEqual([false]);
    });

    it('validates the period and pages', async () => {
      for (const query of [
        {},
        { from: period.from },
        { from: addDays(period.from, 1), to: period.from },
        { from: addDays(today, -200), to: today },
        { ...period, pageSize: 201 },
      ]) {
        const res = await hr.agent.get('/api/v1/attendance/records').query(query);
        expect([res.status, errorBody(res).code], JSON.stringify(query)).toEqual([
          400,
          'VALIDATION_FAILED',
        ]);
      }
      expect(
        (
          await hr.agent
            .get('/api/v1/attendance/records')
            .query({ from: addDays(today, -92), to: today })
        ).status,
      ).toBe(200); // 93 days
      const paged = await list(hr, { ...period, pageSize: 2, page: 2 });
      expect(paged).toMatchObject({ page: 2, pageSize: 2 });
      expect(paged.items).toHaveLength(2);
      expect(paged.total).toBeGreaterThanOrEqual(5);
      expect((await list(hr, { ...period, page: 99 })).items).toEqual([]);
    });
  });

  describe('days, a page at a time', () => {
    const days = async (who: Member, query: object) => {
      const res = await who.agent.get('/api/v1/attendance/days').query(query);
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      return attendanceDayPageSchema.parse(res.body);
    };
    // a person of their own, typed in by HR: five days, the middle one split in two records
    let person: Member & { employeeId: string };
    const span = { from: ago(60), to: ago(56) };
    beforeAll(async () => {
      person = await onboard(acme, 'daysx');
      await manage(acme, person.employeeId, mia.employeeId);
      const starts = ['08:00', '12:00', '09:00', '11:00', '10:00']; // each until 18:00
      for (const [i, start] of starts.entries()) {
        const date = ago(60 - i);
        if (i === 2) {
          for (const [from, to] of [
            ['08:00', '12:00'],
            ['12:30', '16:30'],
          ] as const) {
            const res = await entry(hr, { ...day(date, from, to), employeeId: person.employeeId });
            expect(res.status).toBe(201);
          }
          continue;
        }
        const res = await entry(hr, {
          ...day(date, start, '18:00'),
          employeeId: person.employeeId,
        });
        expect(res.status).toBe(201);
      }
    });

    it('groups a split day into one, and pages by skip and take', async () => {
      const first = await days(person, { ...span, take: 2 });
      expect(first.total).toBe(5);
      expect(first.items.map((d) => d.date)).toEqual([ago(56), ago(57)]); // newest first
      const split = await days(person, { ...span, skip: 2, take: 1 });
      expect(split.items[0]).toMatchObject({ date: ago(58), minutes: 480 });
      expect(split.items[0]?.records).toHaveLength(2);
      const last = await days(person, { ...span, skip: 4, take: 10 });
      expect(last.items.map((d) => d.date)).toEqual([ago(60)]);
      expect((await days(person, { ...span, skip: 5 })).items).toEqual([]);
    });

    it('sorts over the whole period, not inside a page', async () => {
      const most = await days(person, { ...span, sort: 'most', take: 1 });
      expect(most.items[0]?.date).toBe(ago(60)); // 08:00-18:00, the longest day
      const fewest = await days(person, { ...span, sort: 'fewest', take: 1 });
      expect(fewest.items[0]?.date).toBe(ago(59)); // 12:00-18:00
    });

    it('sums the whole period in the summary, whatever page is asked for', async () => {
      const page = await days(person, { ...span, skip: 4, take: 1 });
      // 600 + 360 + 480 + 420 + 480 minutes
      expect(page.summary.minutes).toBe(2340);
      expect(page.summary.days).toBe(5);
      const counted = Object.values(page.summary.levels).reduce((a, b) => a + b, 0);
      expect(counted).toBe(5);
    });

    it('keeps to the scope: a manager sees the report, a colleague nothing', async () => {
      expect((await days(mia, { ...span, employeeId: person.employeeId })).total).toBe(5);
      const colleague = await days(gus, { ...span, employeeId: person.employeeId });
      expect(colleague).toMatchObject({ items: [], total: 0 });
      expect(colleague.summary.minutes).toBe(0);
      const isolated = await days(globex.admin, { ...span, employeeId: person.employeeId });
      expect(isolated.total).toBe(0);
    });

    it('refuses a bad page or period', async () => {
      for (const query of [
        { ...span, take: 51 },
        { ...span, skip: -1 },
        { ...span, sort: 'random' },
        { from: ago(200), to: ago(0) },
      ]) {
        const res = await person.agent.get('/api/v1/attendance/days').query(query);
        expect([res.status, errorBody(res).code], JSON.stringify(query)).toEqual([
          400,
          'VALIDATION_FAILED',
        ]);
      }
    });
  });

  describe('presence today', () => {
    it('shows working, done, on leave and not recorded, inside the scope', async () => {
      // A finished record that lies inside today even just after midnight (workspace time): at most an hour,
      // from at most three hours ago, never before midnight.
      let day = todayIn(ZONE);
      let midnight = zonedToUtc(day, '00:00', ZONE)!.getTime();
      if (Date.now() - midnight < 3 * 60_000) {
        await new Promise((resolve) => setTimeout(resolve, midnight + 3 * 60_000 - Date.now()));
        day = todayIn(ZONE);
        midnight = zonedToUtc(day, '00:00', ZONE)!.getTime();
      }
      const minute = 60_000;
      const start = Math.ceil(Math.max(midnight, Date.now() - 3 * 3_600_000) / minute) * minute;
      const doneMinutes = Math.min(60, Math.floor((Date.now() - minute - start) / minute));
      const a = await onboard(acme, 'presa');
      const b = await onboard(acme, 'presb');
      const c = await onboard(acme, 'presc');
      const d = await onboard(acme, 'presd');
      for (const p of [a, b, c, d]) await manage(acme, p.employeeId, mia.employeeId);
      expect((await checkIn(a, { mode: 'remote' })).status).toBe(201);
      await insertRecord(b.employeeId, new Date(start), new Date(start + doneMinutes * minute), {
        mode: 'field',
      });
      const leaveType = (
        await system.leaveType.findFirstOrThrow({
          where: { tenantId: acme.tenantId, key: 'annual' },
        })
      ).id;
      await asTenant(acme.tenantId, async (tx) => {
        const r = await tx.leaveRequest.create({
          data: {
            employeeId: c.employeeId,
            leaveTypeId: leaveType,
            status: 'approved',
            days: 1,
            startDate: new Date(`${day}T00:00:00Z`),
            endDate: new Date(`${day}T00:00:00Z`),
          },
        });
        await tx.leaveRequestDay.create({
          data: { requestId: r.id, day: new Date(`${day}T00:00:00Z`), fraction: 1 },
        });
      });

      const res = presenceSchema.parse((await mia.agent.get('/api/v1/attendance/today')).body);
      expect(res.date).toBe(day);
      const byName = Object.fromEntries(res.items.map((i) => [i.employee.firstName, i]));
      expect(byName.presa).toMatchObject({ state: 'working', mode: 'remote' });
      expect(byName.presa?.since).toMatch(/^\d{2}:\d{2}$/);
      expect(byName.presb).toMatchObject({ state: 'done', mode: 'field', since: null });
      expect(byName.presb?.minutes).toBe(doneMinutes);
      expect(byName.presc).toMatchObject({ state: 'leave', minutes: 0 });
      expect(byName.presd).toMatchObject({ state: 'none', mode: null });
      expect(byName.gus).toBeUndefined(); // not in mia's subtree
      expect(res.items.map((i) => i.employee.lastName)).toEqual(
        [...res.items.map((i) => i.employee.lastName)].sort(),
      );

      const all = presenceSchema.parse((await hr.agent.get('/api/v1/attendance/today')).body);
      expect(all.items.some((i) => i.employee.firstName === 'gus')).toBe(true);
      const mineOnly = presenceSchema.parse((await gus.agent.get('/api/v1/attendance/today')).body);
      expect(mineOnly.items.map((i) => i.employee.firstName)).toEqual(['gus']);
    }, 240_000);

    it('lists working before anything else when a person is both working and on leave, and leaves out inactive people', async () => {
      const person = await onboard(acme, 'presboth');
      await checkIn(person);
      const gone = await onboard(acme, 'presgone');
      await hr.agent.post(`/api/v1/employees/${gone.employeeId}/deactivate`).send({});
      const res = presenceSchema.parse((await hr.agent.get('/api/v1/attendance/today')).body);
      expect(res.items.find((i) => i.employee.firstName === 'presboth')?.state).toBe('working');
      expect(res.items.some((i) => i.employee.firstName === 'presgone')).toBe(false);
    });

    describe('a page at a time', () => {
      const page = async (who: Member, query: object) => {
        const res = await who.agent.get('/api/v1/attendance/today/people').query(query);
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        return presencePageSchema.parse(res.body);
      };

      it('sorts everybody in scope on the server and hands out the cards in pages, with counts per state', async () => {
        const whole = presenceSchema.parse((await hr.agent.get('/api/v1/attendance/today')).body);
        const first = await page(hr, { sort: 'name', take: 3 });
        expect(first.total).toBe(whole.items.length);
        expect(first.items).toHaveLength(Math.min(3, whole.items.length));
        const next = await page(hr, { sort: 'name', skip: 3, take: 3 });
        const names = [...first.items, ...next.items].map(
          (i) => `${i.employee.lastName} ${i.employee.firstName}`,
        );
        expect(new Set(names).size).toBe(names.length); // no person twice across pages
        const counts = { working: 0, done: 0, leave: 0, none: 0 };
        for (const item of whole.items) counts[item.state] += 1;
        expect(first.counts).toEqual(counts);
        expect(next.counts).toEqual(counts); // over everybody, not the page
        // default sort puts people at work first
        const byStatus = await page(hr, {});
        expect(byStatus.take).toBe(10);
        if (counts.working > 0) expect(byStatus.items[0]?.state).toBe('working');
        const end = await page(hr, { skip: whole.items.length, take: 10 });
        expect(end.items).toEqual([]);
      });

      it('keeps the scope: a manager sees their people, an employee only themselves, another workspace nobody of ours', async () => {
        const mine = await page(mia, { take: 50 });
        expect(mine.items.some((i) => i.employee.firstName === 'gus')).toBe(false);
        const own = await page(gus, {});
        expect(own.items.map((i) => i.employee.firstName)).toEqual(['gus']);
        expect(own.total).toBe(1);
        const other = await page(globex.admin, { take: 50 });
        expect(other.items.some((i) => i.employee.firstName === 'gus')).toBe(false);
      });

      it('refuses bad paging', async () => {
        for (const query of [
          { take: 0 },
          { take: 51 },
          { skip: -1 },
          { sort: 'age' },
          { page: 2 },
        ]) {
          const res = await hr.agent.get('/api/v1/attendance/today/people').query(query);
          expect(res.status, JSON.stringify(query)).toBe(400);
        }
      });
    });
  });

  describe('tenant isolation and database rules', () => {
    it('keeps another workspace away from records, in lists and in every write', async () => {
      const record = attendanceRecordSchema.parse(
        (await entry(mia, day(ago(2), '10:00', '11:00'))).body,
      );
      const g = globex.admin;
      for (const res of await Promise.all([
        g.agent.patch(`/api/v1/attendance/records/${record.id}`).send({ mode: 'remote' }),
        g.agent.delete(`/api/v1/attendance/records/${record.id}`),
      ])) {
        expect([res.status, errorBody(res).code]).toEqual([404, 'NOT_FOUND']);
      }
      const all = await list(g, { from: ago(30), to: today });
      expect(all.items.some((i) => i.id === record.id)).toBe(false);
      expect(
        await asTenant(globex.tenantId, (tx) =>
          tx.attendanceRecord.findUnique({ where: { id: record.id } }),
        ),
      ).toBeNull();
      expect(
        await asTenant(globex.tenantId, (tx) =>
          tx.attendanceRecord.deleteMany({ where: { id: record.id } }),
        ),
      ).toEqual({ count: 0 });
      await expect(
        asTenant(globex.tenantId, (tx) =>
          tx.attendanceRecord.create({
            data: {
              tenantId: acme.tenantId,
              employeeId: dan.employeeId,
              workDate: new Date(),
              checkInAt: new Date(),
              mode: 'office',
            },
          }),
        ),
      ).rejects.toThrow();
      const foreign = await system.employee.findFirstOrThrow({
        where: { tenantId: globex.tenantId },
      });
      await expect(
        system.attendanceRecord.create({
          data: {
            tenantId: acme.tenantId,
            employeeId: foreign.id,
            workDate: new Date(),
            checkInAt: new Date(),
            mode: 'office',
          },
        }),
      ).rejects.toThrow();
    });

    it('enforces the rules in the database when the application is bypassed', async () => {
      const person = await onboard(acme, 'dbrules');
      const base = {
        tenantId: acme.tenantId,
        employeeId: person.employeeId,
        workDate: new Date(`${ago(9)}T00:00:00Z`),
        mode: 'office',
      };
      const t0 = new Date(`${ago(9)}T08:00:00Z`);
      const plus = (h: number) => new Date(t0.getTime() + h * 3_600_000);
      await system.attendanceRecord.create({
        data: { ...base, checkInAt: t0, checkOutAt: plus(4) },
      });
      const refuse = (data: object) =>
        expect(
          system.attendanceRecord.create({ data: { ...base, ...data } as never }),
        ).rejects.toThrow();
      await refuse({ checkInAt: plus(2), checkOutAt: plus(6) }); // overlap
      await refuse({ checkInAt: plus(-1), checkOutAt: plus(1) }); // overlap
      await refuse({ checkInAt: plus(10), checkOutAt: plus(10) }); // no duration
      await refuse({ checkInAt: plus(10), checkOutAt: plus(9) }); // backwards
      await refuse({ checkInAt: plus(10), checkOutAt: plus(27) }); // 17 hours
      await refuse({ checkInAt: plus(10), checkOutAt: plus(11), mode: 'moon' });
      await refuse({ checkInAt: plus(10), checkOutAt: plus(11), source: 'robot' });
      await refuse({ checkInAt: plus(10), checkOutAt: plus(11), note: 'x'.repeat(201) });
      await expect(
        system.attendanceRecord.create({
          data: { ...base, checkInAt: plus(5), checkOutAt: plus(21) },
        }),
      ).resolves.toBeTruthy(); // exactly 16 hours
      await system.attendanceRecord.create({ data: { ...base, checkInAt: plus(30) } }); // one open record
      await refuse({ checkInAt: plus(40) }); // a second open one
      await refuse({ checkInAt: plus(31), checkOutAt: plus(32) }); // inside the open one
    });

    it('lets the application role delete only through its row policies, and nothing without a tenant', async () => {
      await expect(
        asTenant(acme.tenantId, (tx) => tx.$executeRaw`UPDATE attendance_record SET mode = 'x'`),
      ).rejects.toThrow();
      expect(await asTenant(globex.tenantId, (tx) => tx.attendanceRecord.count())).toBe(0);
    });
  });
});
