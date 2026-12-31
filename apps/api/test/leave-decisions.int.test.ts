import {
  addDays,
  leaveRequestListSchema,
  leaveRequestSchema,
  weekday,
  type SystemRole,
} from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { testDbUrls } from './db-urls.js';
import { errorBody, UNKNOWN, type Member, type Person } from './support/http-workspace.js';
import {
  acme,
  adminEmployeeId,
  annual,
  annualFigures,
  asTenant,
  balance,
  dan,
  decide,
  eve,
  freshWeek,
  globex,
  gus,
  hr,
  manage,
  mia,
  notificationsOf,
  onboard,
  request,
  setUpLeave,
  system,
  testYear,
  today,
} from './support/leave-workspace.js';

describe.skipIf(!testDbUrls())('leave over HTTP (real database)', () => {
  setUpLeave();

  describe('approving and rejecting', () => {
    const pendingFor = async (who: Person) =>
      (await request(who, annual, freshWeek(who), { reason: 'x' })).body.id as string;

    it('lets the direct manager approve; the days move from pending to used', async () => {
      const id = await pendingFor(dan);
      const before = await annualFigures(dan);
      const res = await decide(mia, id, 'approve', 'Enjoy!');
      expect(res.status).toBe(200);
      expect(leaveRequestSchema.parse(res.body)).toMatchObject({
        status: 'approved',
        decisionComment: 'Enjoy!',
        canApprove: false,
      });
      const after = await annualFigures(dan);
      expect(after.used).toBe(before.used + 5);
      expect(after.pending).toBe(before.pending - 5);
      expect(after.remaining).toBe(before.remaining);
      const approval = await system.leaveApproval.findFirstOrThrow({ where: { requestId: id } });
      expect(approval).toMatchObject({
        decision: 'approved',
        comment: 'Enjoy!',
        approverEmployeeId: mia.employeeId,
      });
    });

    it('tells the requester about the decision', async () => {
      const id = await pendingFor(dan);
      await decide(mia, id, 'reject', 'Not this week');
      const items = await notificationsOf(dan);
      const note = items.find((n) => n.type === 'leave.decided' && n.params.requestId === id);
      expect(note?.params).toMatchObject({ status: 'rejected' });
      expect(JSON.stringify(note)).not.toMatch(/Not this week/); // the comment is never in a notification
    });

    it('a rejection frees the days and keeps the comment for the owner', async () => {
      const person = await onboard(acme, 'rejectx');
      await manage(acme, person.employeeId, mia.employeeId);
      const id = await pendingFor(person);
      expect((await annualFigures(person)).pending).toBe(5);
      const res = await decide(mia, id, 'reject', 'Busy period');
      expect(leaveRequestSchema.parse(res.body)).toMatchObject({
        status: 'rejected',
        decisionComment: 'Busy period',
      });
      expect(await annualFigures(person)).toMatchObject({ pending: 0, used: 0, remaining: 20 });
      const mine = leaveRequestListSchema.parse(
        (await person.agent.get('/api/v1/leave/requests').query({ status: 'rejected' })).body,
      );
      expect(mine.items[0]?.decisionComment).toBe('Busy period');
    });

    it('limits managers to direct reports and lets HR/Admin decide for everybody', async () => {
      const id = await pendingFor(eve); // eve reports to dan, below mia
      const noScope = await decide(mia, id, 'approve');
      expect([noScope.status, errorBody(noScope).code]).toEqual([403, 'FORBIDDEN']);
      expect((await decide(hr, id, 'approve')).status).toBe(200);
      const gusId = await pendingFor(gus);
      expect((await decide(mia, gusId, 'reject')).status).toBe(403);
      expect((await decide(acme.admin, gusId, 'reject')).status).toBe(200);
    });

    it('never lets anybody decide their own request, whatever their role', async () => {
      const miaId = await pendingFor(mia);
      for (const who of [mia]) {
        const res = await decide(who, miaId, 'approve');
        expect([res.status, errorBody(res).code]).toEqual([403, 'FORBIDDEN']);
        expect((await decide(who, miaId, 'reject')).status).toBe(403);
      }
      const hrId = await pendingFor(hr);
      expect((await decide(hr, hrId, 'approve')).status).toBe(403);
      const adminReq = (
        await request({ ...acme.admin, employeeId: adminEmployeeId } as Person, annual, freshWeek())
      ).body.id as string;
      expect((await decide(acme.admin, adminReq, 'approve')).status).toBe(403);
      // escalation: somebody else can
      expect((await decide(acme.admin, miaId, 'approve')).status).toBe(200); // manager's request -> her manager (admin)
      expect((await decide(acme.admin, hrId, 'approve')).status).toBe(200); // HR's request -> admin
      expect((await decide(hr, adminReq, 'approve')).status).toBe(200); // admin's request -> HR
      for (const id of [miaId, hrId, adminReq]) {
        const row = await system.leaveRequest.findUniqueOrThrow({ where: { id } });
        expect(row.status).toBe('approved');
      }
    });

    it('decides a request once, even when two approvers act at the same time', async () => {
      const id = await pendingFor(dan);
      const results = await Promise.all([
        decide(mia, id, 'approve'),
        decide(hr, id, 'reject'),
        decide(acme.admin, id, 'approve'),
      ]);
      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409).map((r) => errorBody(r).params)).toEqual([
        { field: 'status' },
        { field: 'status' },
      ]);
      expect(await system.leaveApproval.count({ where: { requestId: id } })).toBe(1);
    });

    it('rejects deciding twice, long comments, unknown ids and non-approvers', async () => {
      const id = await pendingFor(dan);
      expect((await decide(mia, id, 'approve')).status).toBe(200);
      const again = await decide(mia, id, 'reject');
      expect([again.status, errorBody(again).params]).toEqual([409, { field: 'status' }]);
      const fresh = await pendingFor(dan);
      expect((await decide(mia, fresh, 'approve', 'x'.repeat(301))).status).toBe(400);
      expect(
        (
          await mia.agent
            .post(`/api/v1/leave/requests/${fresh}/approve`)
            .send({ status: 'approved' })
        ).status,
      ).toBe(400);
      expect((await decide(mia, UNKNOWN, 'approve')).status).toBe(404);
      expect((await mia.agent.post('/api/v1/leave/requests/nope/approve').send({})).status).toBe(
        400,
      );
      for (const who of [dan, eve, gus]) {
        const res = await decide(who, fresh, 'approve');
        expect([res.status, errorBody(res).code]).toEqual([403, 'FORBIDDEN']);
      }
    });

    it('lists what a person may decide, never their own', async () => {
      const mine = await pendingFor(mia);
      const forDan = await pendingFor(dan);
      const forEve = await pendingFor(eve);
      const ids = async (who: Member) =>
        leaveRequestListSchema
          .parse(
            (
              await who.agent
                .get('/api/v1/leave/requests')
                .query({ approvable: 'true', pageSize: 100 })
            ).body,
          )
          .items.map((r) => r.id);
      const miaIds = await ids(mia);
      expect(miaIds).toContain(forDan);
      expect(miaIds).not.toContain(forEve); // below her, but not a direct report
      expect(miaIds).not.toContain(mine); // her own
      const hrIds = await ids(hr);
      expect(hrIds).toEqual(expect.arrayContaining([forDan, forEve, mine]));
      expect(await ids(dan)).toEqual([]);
      expect((await ids(acme.admin)).length).toBeGreaterThan(0);
      // after deciding it disappears
      await decide(mia, forDan, 'approve');
      expect(await ids(mia)).not.toContain(forDan);
    });
  });

  describe('cancelling', () => {
    it('lets the owner cancel a pending or a future approved request and frees the days', async () => {
      const person = await onboard(acme, 'cancelx');
      await manage(acme, person.employeeId, mia.employeeId);
      const id = (await request(person, annual, freshWeek(person))).body.id as string;
      expect((await annualFigures(person)).pending).toBe(5);
      const res = await decide(person, id, 'cancel');
      expect(leaveRequestSchema.parse(res.body)).toMatchObject({
        status: 'cancelled',
        canCancel: false,
      });
      expect(await annualFigures(person)).toMatchObject({ pending: 0, used: 0 });

      const approved = (await request(person, annual, freshWeek(person))).body.id as string;
      await decide(mia, approved, 'approve');
      expect((await decide(person, approved, 'cancel')).status).toBe(200);
      const items = await notificationsOf(mia);
      expect(
        items.some(
          (n) =>
            n.type === 'leave.cancelled' &&
            n.params.requestId === approved &&
            n.params.by === 'employee',
        ),
      ).toBe(true);
      const again = await decide(person, approved, 'cancel');
      expect([again.status, errorBody(again).params]).toEqual([409, { field: 'status' }]);
    });

    it('does not let the owner cancel leave that has already started; an approver can', async () => {
      const person = await onboard(acme, 'cancelpast');
      await manage(acme, person.employeeId, mia.employeeId);
      let start = addDays(today, -7);
      while (weekday(start) !== 1) start = addDays(start, 1);
      const id = (await request(person, annual, { startDate: start, endDate: addDays(start, 4) }))
        .body.id as string;
      await decide(mia, id, 'approve');
      const owner = await decide(person, id, 'cancel');
      expect([owner.status, errorBody(owner).params]).toEqual([409, { field: 'status' }]);
      const byManager = await decide(mia, id, 'cancel', 'Booked by mistake');
      expect(leaveRequestSchema.parse(byManager.body).status).toBe('cancelled');
      const items = await notificationsOf(person);
      expect(items.some((n) => n.type === 'leave.cancelled' && n.params.by === 'approver')).toBe(
        true,
      );
      expect(JSON.stringify(items)).not.toMatch(/Booked by mistake/);
    });

    it('does not let colleagues or other managers cancel', async () => {
      const id = (await request(dan, annual, freshWeek(dan))).body.id as string;
      for (const who of [gus, eve]) {
        const res = await decide(who, id, 'cancel');
        expect([res.status, errorBody(res).code]).toEqual([403, 'FORBIDDEN']);
      }
      const other = await onboard(acme, 'othermgr', 'manager');
      expect((await decide(other, id, 'cancel')).status).toBe(403);
      expect((await decide(globex.admin, id, 'cancel')).status).toBe(404);
      expect((await decide(mia, UNKNOWN, 'cancel')).status).toBe(404);
      expect((await decide(mia, id, 'cancel')).status).toBe(200); // her direct report
    });
  });

  describe('notifying approvers', () => {
    it('tells the manager when the manager may approve', async () => {
      const id = (await request(dan, annual, freshWeek(dan))).body.id as string;
      const items = await notificationsOf(mia);
      const note = items.find((n) => n.type === 'leave.requested' && n.params.requestId === id);
      expect(note?.params).toMatchObject({
        employeeName: 'dan Test',
        days: 5,
        autoApproved: false,
      });
      expect(JSON.stringify(note)).not.toMatch(/annual|reason/i);
      // not HR: the manager is the approver
      const hrItems = await notificationsOf(hr);
      expect(hrItems.some((n) => n.params.requestId === id)).toBe(false);
    });

    it('falls back to HR and Admin when there is no manager, but never to the requester', async () => {
      const id = (await request(gus, annual, freshWeek(gus))).body.id as string;
      for (const who of [hr, acme.admin]) {
        expect(
          (await notificationsOf(who)).some(
            (n) => n.type === 'leave.requested' && n.params.requestId === id,
          ),
        ).toBe(true);
      }
      expect((await notificationsOf(gus)).some((n) => n.params.requestId === id)).toBe(false);
      // an approver's own request does not notify themselves
      const hrId = (await request(hr, annual, freshWeek(hr))).body.id as string;
      expect(
        (await notificationsOf(hr)).some(
          (n) => n.type === 'leave.requested' && n.params.requestId === hrId,
        ),
      ).toBe(false);
    });
  });

  describe('when an employee leaves', () => {
    const mkPerson = async (name: string, role: SystemRole, managerId: string) => {
      const who = await onboard(acme, name, role);
      expect((await manage(acme, who.employeeId, managerId)).status).toBe(204);
      const adjust = await hr.agent.post('/api/v1/leave/balances/adjustments').send({
        employeeId: who.employeeId,
        leaveTypeId: annual,
        year: testYear,
        delta: 60,
      });
      expect(adjust.status).toBe(201);
      return who;
    };
    const deactivate = (employeeId: string) =>
      hr.agent.post(`/api/v1/employees/${employeeId}/deactivate`).send({});
    const statusOf = async (who: Member, id: string) =>
      (await who.agent.get('/api/v1/leave/requests').query({ pageSize: 100 })).body.items.find(
        (r: { id: string }) => r.id === id,
      )?.status as string | undefined;

    it('keeps pending requests of the leaver, still decided by their manager', async () => {
      const boss = await mkPerson('lvboss', 'manager', adminEmployeeId);
      const leaver = await mkPerson('lvleaver', 'employee', boss.employeeId);
      const id = (await request(leaver, annual, freshWeek(leaver))).body.id as string;

      expect((await deactivate(leaver.employeeId)).status).toBe(200);

      expect(await statusOf(boss, id)).toBe('pending');
      const pending = await boss.agent.get('/api/v1/leave/requests').query({ approvable: true });
      expect(pending.body.items.map((r: { id: string }) => r.id)).toContain(id);
      // an unrelated manager still has no say
      expect((await decide(mia, id, 'approve')).status).toBe(403);
      expect((await decide(boss, id, 'approve')).status).toBe(200);
    });

    it('hands the pending requests of a leaving manager’s reports to the next manager', async () => {
      const boss = await mkPerson('inhboss', 'manager', adminEmployeeId);
      const sub = await mkPerson('inhsub', 'employee', boss.employeeId);
      const pending = (await request(sub, annual, freshWeek(sub))).body.id as string;
      const decided = (await request(sub, annual, freshWeek(sub))).body.id as string;
      expect((await decide(boss, decided, 'approve')).status).toBe(200);
      const rejected = (await request(sub, annual, freshWeek(sub))).body.id as string;
      expect((await decide(boss, rejected, 'reject')).status).toBe(200);
      // the new approver has not been told yet, and is not the boss's own request notified to anyone else
      expect((await notificationsOf(acme.admin)).some((n) => n.params.requestId === pending)).toBe(
        false,
      );

      expect((await deactivate(boss.employeeId)).status).toBe(200);

      expect(await statusOf(sub, pending)).toBe('pending');
      const told = (await notificationsOf(acme.admin)).filter((n) => n.type === 'leave.requested');
      expect(told.filter((n) => n.params.requestId === pending)).toHaveLength(1);
      expect(told[0]?.params).toMatchObject({ employeeName: 'inhsub Test', autoApproved: false });
      // decided requests are not announced again
      for (const done of [decided, rejected]) {
        expect(told.some((n) => n.params.requestId === done)).toBe(false);
      }
      // the new manager can decide; the leaver and a stranger cannot
      expect((await decide(mia, pending, 'approve')).status).toBe(403);
      expect((await decide(boss, pending, 'approve')).status).toBe(401);
      expect((await decide(acme.admin, pending, 'approve')).status).toBe(200);
    });

    it('tells HR and Admin when the new manager is nobody', async () => {
      const top = await mkPerson('inhtop', 'manager', adminEmployeeId);
      const low = await mkPerson('inhlow', 'employee', top.employeeId);
      expect((await manage(acme, top.employeeId, null)).status).toBe(204);
      const id = (await request(low, annual, freshWeek(low))).body.id as string;
      expect((await deactivate(top.employeeId)).status).toBe(200);
      for (const who of [hr, acme.admin]) {
        expect(
          (await notificationsOf(who)).some(
            (n) => n.type === 'leave.requested' && n.params.requestId === id,
          ),
        ).toBe(true);
      }
      expect((await notificationsOf(low)).some((n) => n.params.requestId === id)).toBe(false);
    });
  });

  describe('tenant isolation', () => {
    it('keeps requests, balances and types of one workspace away from another', async () => {
      const id = (await request(dan, annual, freshWeek(dan))).body.id as string;
      const g = globex.admin;
      const own = (await g.agent.get('/api/v1/employees/me')).body.id as string;
      for (const res of await Promise.all([
        decide(g, id, 'approve'),
        decide(g, id, 'reject'),
        decide(g, id, 'cancel'),
      ])) {
        expect([res.status, errorBody(res).code]).toEqual([404, 'NOT_FOUND']);
      }
      expect((await balance(g, dan.employeeId)).status).toBe(404);
      const adjust = await g.agent
        .post('/api/v1/leave/balances/adjustments')
        .send({ employeeId: dan.employeeId, leaveTypeId: annual, year: 2026, delta: 5 });
      expect(adjust.status).toBe(404);
      expect(
        (await g.agent.patch(`/api/v1/leave/types/${annual}`).send({ isActive: false })).status,
      ).toBe(404);
      const list = leaveRequestListSchema.parse(
        (await g.agent.get('/api/v1/leave/requests').query({ pageSize: 100 })).body,
      );
      expect(list.items.some((r) => r.id === id)).toBe(false);
      // a request of globex's admin for acme's type id is refused
      const cross = await request({ ...g, employeeId: own } as Person, annual, freshWeek());
      expect([cross.status, errorBody(cross).code]).toEqual([400, 'VALIDATION_FAILED']);
      expect((await system.leaveRequest.findUniqueOrThrow({ where: { id } })).status).toBe(
        'pending',
      );
    });

    it('has its own types, settings and holidays per workspace', async () => {
      const g = globex.admin;
      const types = (await g.agent.get('/api/v1/leave/types')).body as { id: string }[];
      expect(types).toHaveLength(4);
      expect(types.some((t) => t.id === annual)).toBe(false);
      await hr.agent.put('/api/v1/leave/settings').send({ hideSickTypeFromTeam: true });
      expect((await g.agent.get('/api/v1/leave/settings')).body.hideSickTypeFromTeam).toBe(false);
      await hr.agent.put('/api/v1/leave/settings').send({ hideSickTypeFromTeam: false });
    });

    it('is enforced by the database for every leave table', async () => {
      const row = await system.leaveRequest.findFirstOrThrow({
        where: { tenantId: acme.tenantId },
      });
      expect(
        await asTenant(globex.tenantId, (tx) =>
          tx.leaveRequest.findUnique({ where: { id: row.id } }),
        ),
      ).toBeNull();
      expect(
        await asTenant(globex.tenantId, (tx) =>
          tx.leaveRequest.updateMany({ where: { id: row.id }, data: { status: 'approved' } }),
        ),
      ).toEqual({ count: 0 });
      expect(
        await asTenant(globex.tenantId, (tx) => tx.leaveType.findMany({ where: { id: annual } })),
      ).toEqual([]);
      await expect(
        asTenant(globex.tenantId, (tx) =>
          tx.leaveRequest.create({
            data: {
              tenantId: acme.tenantId,
              employeeId: dan.employeeId,
              leaveTypeId: annual,
              startDate: new Date('2030-01-07'),
              endDate: new Date('2030-01-07'),
              days: 1,
            },
          }),
        ),
      ).rejects.toThrow();
      await expect(
        system.leaveRequest.create({
          data: {
            tenantId: globex.tenantId,
            employeeId: dan.employeeId,
            leaveTypeId: annual,
            startDate: new Date('2030-01-07'),
            endDate: new Date('2030-01-07'),
            days: 1,
          },
        }),
      ).rejects.toThrow(); // composite foreign keys: no mixing of workspaces
    });
  });

  describe('database safety nets', () => {
    const base = () => ({
      tenantId: acme.tenantId,
      employeeId: gus.employeeId,
      leaveTypeId: annual,
      startDate: new Date('2031-03-03'),
      endDate: new Date('2031-03-04'),
      days: 2,
    });

    it('refuses overlapping active requests even when the application is bypassed, but not cancelled ones', async () => {
      const first = await system.leaveRequest.create({ data: base() });
      await expect(
        system.leaveRequest.create({
          data: { ...base(), startDate: new Date('2031-03-04'), endDate: new Date('2031-03-05') },
        }),
      ).rejects.toThrow(/leave_request_no_overlap|exclusion/);
      await system.leaveRequest.update({ where: { id: first.id }, data: { status: 'cancelled' } });
      await expect(system.leaveRequest.create({ data: base() })).resolves.toBeTruthy();
    });

    it.each([
      ['an unknown status', { status: 'maybe' }],
      ['an end before the start', { endDate: new Date('2031-02-01') }],
      ['zero days', { days: 0 }],
      ['quarter days', { days: 1.25 }],
      [
        'a half day on both ends of one day',
        { endDate: new Date('2031-03-03'), halfDayStart: true, halfDayEnd: true, days: 0.5 },
      ],
      ['a reason over 300 characters', { reason: 'x'.repeat(301) }],
    ])('refuses %s', async (_label, data) => {
      await expect(
        system.leaveRequest.create({
          data: {
            ...base(),
            startDate: new Date('2032-05-03'),
            endDate: new Date('2032-05-04'),
            ...data,
          },
        }),
      ).rejects.toThrow();
    });

    it('lets the application role neither delete requests nor rewrite counted days and decisions', async () => {
      await expect(
        asTenant(acme.tenantId, (tx) => tx.$executeRaw`DELETE FROM leave_request`),
      ).rejects.toThrow(/permission denied/);
      await expect(
        asTenant(
          acme.tenantId,
          (tx) => tx.$executeRaw`UPDATE leave_request_day SET fraction = 0.5`,
        ),
      ).rejects.toThrow(/permission denied/);
      await expect(
        asTenant(acme.tenantId, (tx) => tx.$executeRaw`DELETE FROM leave_approval`),
      ).rejects.toThrow(/permission denied/);
      await expect(
        asTenant(
          acme.tenantId,
          (tx) => tx.$executeRaw`UPDATE leave_approval SET decision = 'approved'`,
        ),
      ).rejects.toThrow(/permission denied/);
      await expect(
        asTenant(acme.tenantId, (tx) => tx.$executeRaw`DELETE FROM leave_type`),
      ).rejects.toThrow(/permission denied/);
    });

    it('refuses invalid types, policies and holidays', async () => {
      const t = acme.tenantId;
      await expect(
        system.leaveType.create({ data: { tenantId: t, key: 'annual' } }),
      ).rejects.toThrow(); // second annual
      await expect(
        system.leaveType.create({ data: { tenantId: t, key: 'weird' } }),
      ).rejects.toThrow();
      await expect(system.leaveType.create({ data: { tenantId: t, name: ' ' } })).rejects.toThrow();
      await expect(
        system.leaveType.create({ data: { tenantId: t, key: 'unpaid', name: 'Both' } }),
      ).rejects.toThrow();
      await expect(
        system.leaveType.create({ data: { tenantId: t, name: 'Hex', color: '#ff0000' } }),
      ).rejects.toThrow();
      await expect(
        system.leavePolicy.update({
          where: { tenantId_leaveTypeId: { tenantId: t, leaveTypeId: annual } },
          data: { annualAllowanceDays: 400 },
        }),
      ).rejects.toThrow();
      await expect(
        system.holiday.create({
          data: { tenantId: t, date: new Date('2031-01-01'), name: 'x', country: 'de' },
        }),
      ).rejects.toThrow();
    });
  });
});
