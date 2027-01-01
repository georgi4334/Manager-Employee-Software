import {
  addDays,
  leaveBalancesSchema,
  leavePreviewSchema,
  leaveRequestListSchema,
  leaveRequestSchema,
  weekday,
} from '@intime/contracts';
import { beforeAll, describe, expect, it } from 'vitest';
import { testDbUrls } from './db-urls.js';
import {
  errorBody,
  httpWorkspaceHelpers,
  UNKNOWN,
  type Member,
  type Person,
} from './support/http-workspace.js';
import {
  accept,
  acme,
  annual,
  annualFigures,
  app,
  balance,
  body,
  dan,
  decide,
  eve,
  freshWeek,
  globex,
  gus,
  hr,
  manage,
  mia,
  monday,
  notificationsOf,
  onboard,
  request,
  reserve,
  setUpLeave,
  sick,
  system,
  testYear,
  today,
  unpaid,
  week,
} from './support/leave-workspace.js';

describe.skipIf(!testDbUrls())('leave over HTTP (real database)', () => {
  setUpLeave();
  let uniq = 0;

  describe('requesting leave', () => {
    it('previews the counted days without saving anything', async () => {
      const w = freshWeek(dan);
      const before = await system.leaveRequest.count();
      const p = leavePreviewSchema.parse(
        (await dan.agent.post('/api/v1/leave/requests/preview').send(body(annual, w))).body,
      );
      expect(p).toMatchObject({ days: 5, enough: true });
      expect(p.remainingAfter).toBe((await annualFigures(dan)).remaining - 5);
      expect(await system.leaveRequest.count()).toBe(before);
      const weekend = leavePreviewSchema.parse(
        (
          await dan.agent.post('/api/v1/leave/requests/preview').send(
            body(annual, {
              startDate: addDays(w.startDate, 5),
              endDate: addDays(w.startDate, 6),
            }),
          )
        ).body,
      );
      expect(weekend.days).toBe(0);
    });

    it('creates a pending annual request, counted as pending in the balance', async () => {
      const person = await onboard(acme, 'reqx');
      await manage(acme, person.employeeId, mia.employeeId);
      const w = freshWeek(person);
      const res = await request(person, annual, w, { reason: ' Family trip ' });
      expect(res.status).toBe(201);
      const r = leaveRequestSchema.parse(res.body);
      expect(r).toMatchObject({
        status: 'pending',
        days: 5,
        reason: 'Family trip',
        masked: false,
        canCancel: true,
        canApprove: false,
      });
      expect(r.leaveType).toMatchObject({ key: 'annual' });
      expect(await annualFigures(person)).toMatchObject({ pending: 5, used: 0, remaining: 15 });
      const days = await system.leaveRequestDay.findMany({ where: { requestId: r.id } });
      expect(days).toHaveLength(5);
    });

    it('counts half days', async () => {
      const person = await onboard(acme, 'reqhalf');
      const w = freshWeek(person);
      const res = await request(person, annual, w, { halfDayStart: true, halfDayEnd: true });
      expect(leaveRequestSchema.parse(res.body).days).toBe(4);
      const single = await request(
        person,
        annual,
        { startDate: addDays(w.endDate, 3), endDate: addDays(w.endDate, 3) },
        { halfDayEnd: true },
      );
      expect(leaveRequestSchema.parse(single.body).days).toBe(0.5);
    });

    it.each([
      [
        'an end before the start',
        (w: { startDate: string; endDate: string }) => ({
          startDate: w.endDate,
          endDate: w.startDate,
        }),
        400,
        'VALIDATION_FAILED',
      ],
      [
        'only a weekend',
        (w: { startDate: string; endDate: string }) => ({
          startDate: addDays(w.startDate, 5),
          endDate: addDays(w.startDate, 6),
        }),
        400,
        'NO_WORKING_DAYS',
      ],
      [
        'a start more than 60 days back',
        () => ({ startDate: addDays(today, -61), endDate: addDays(today, -60) }),
        400,
        'VALIDATION_FAILED',
      ],
      [
        'an end more than two years ahead',
        () => ({ startDate: addDays(today, 365 * 2 + 30), endDate: addDays(today, 365 * 2 + 31) }),
        400,
        'VALIDATION_FAILED',
      ],
      [
        'a request longer than a year',
        (w: { startDate: string }) => ({
          startDate: w.startDate,
          endDate: addDays(w.startDate, 400),
        }),
        400,
        'VALIDATION_FAILED',
      ],
    ])('rejects %s', async (_label, make, status, code) => {
      const person = await onboard(acme, `rej${uniq++}x`);
      const w = freshWeek(person);
      const res = await request(person, annual, make(w));
      expect([res.status, errorBody(res).code]).toEqual([status, code]);
      expect(await system.leaveRequest.count({ where: { employeeId: person.employeeId } })).toBe(0);
    });

    it('rejects half-day on both ends of one day, unknown types, inactive types and mass assignment', async () => {
      const person = await onboard(acme, 'rejmore');
      const w = freshWeek(person);
      const day = { startDate: w.startDate, endDate: w.startDate };
      expect(
        (await request(person, annual, day, { halfDayStart: true, halfDayEnd: true })).status,
      ).toBe(400);
      expect((await request(person, UNKNOWN, w)).status).toBe(400);
      const off = (
        await hr.agent.post('/api/v1/leave/types').send({
          name: 'Off',
          tracksBalance: false,
          requiresApproval: true,
          isSick: false,
          color: 'info',
        })
      ).body.id as string;
      await hr.agent.patch(`/api/v1/leave/types/${off}`).send({ isActive: false });
      expect((await request(person, off, w)).status).toBe(400);
      for (const extra of [{ employeeId: gus.employeeId }, { status: 'approved' }, { days: 1 }]) {
        const res = await request(person, annual, w, extra);
        expect([res.status, errorBody(res).code]).toEqual([400, 'VALIDATION_FAILED']);
      }
      expect(
        (await request(person, annual, { startDate: '31.10.2026', endDate: w.endDate })).status,
      ).toBe(400);
    });

    it('needs an employee record and an active employee', async () => {
      const lone = await (async () => {
        const res = await acme.admin.agent
          .post('/api/v1/users/invitations')
          .send({ email: 'lonex@acme.eu' });
        expect(res.status).toBe(201);
        return accept('lonex@acme.eu');
      })();
      const res = await request(lone, annual, freshWeek(lone));
      expect([res.status, errorBody(res).code]).toEqual([404, 'NOT_FOUND']);
      expect(
        (await lone.agent.post('/api/v1/leave/requests/preview').send(body(annual, freshWeek())))
          .status,
      ).toBe(404);
    });

    it('requires sign-in', async () => {
      const { agent } = httpWorkspaceHelpers(() => app);
      expect(
        (await agent().post('/api/v1/leave/requests').send(body(annual, freshWeek()))).status,
      ).toBe(401);
      expect((await agent().get('/api/v1/leave/requests')).status).toBe(401);
    });

    it('allows exactly the remaining balance and refuses half a day more, with the numbers', async () => {
      const person = await onboard(acme, 'exactx');
      const first = week(reserve(person, 4));
      // four working weeks, the last day only until noon: 19.5 days
      const big = await request(
        person,
        annual,
        { startDate: first.startDate, endDate: addDays(first.startDate, 25) },
        { halfDayEnd: true },
      );
      expect(big.status).toBe(201);
      expect(leaveRequestSchema.parse(big.body).days).toBe(19.5);
      expect((await annualFigures(person)).remaining).toBe(0.5);

      // too much: refused, nothing is saved
      const w = freshWeek(person);
      const over = await request(person, annual, {
        startDate: w.startDate,
        endDate: addDays(w.startDate, 1),
      });
      expect([over.status, errorBody(over).code]).toEqual([409, 'INSUFFICIENT_BALANCE']);
      expect(errorBody(over).params).toMatchObject({ available: 0.5, requested: 2 });
      expect(await system.leaveRequest.count({ where: { employeeId: person.employeeId } })).toBe(1);

      // exactly what is left is fine, then nothing more
      const exact = await request(
        person,
        annual,
        { startDate: w.startDate, endDate: w.startDate },
        { halfDayStart: true },
      );
      expect(exact.status).toBe(201);
      expect((await annualFigures(person)).remaining).toBe(0);
      const day2 = addDays(w.startDate, 1);
      const more = await request(
        person,
        annual,
        { startDate: day2, endDate: day2 },
        { halfDayEnd: true },
      );
      expect([more.status, errorBody(more).code]).toEqual([409, 'INSUFFICIENT_BALANCE']);
      // a type without balance is not affected
      expect((await request(person, unpaid, { startDate: day2, endDate: day2 })).status).toBe(201);
    });

    it('does not let two simultaneous requests together exceed the balance', async () => {
      const person = await onboard(acme, 'racex');
      await annualFigures(person); // the balance row exists, so the race is decided by the lock alone
      const a = week(reserve(person, 4));
      const b = week(reserve(person, 4));
      // two 15 day requests cannot both fit into 20 days
      const results = await Promise.all([
        request(person, annual, { startDate: a.startDate, endDate: addDays(a.startDate, 18) }),
        request(person, annual, { startDate: b.startDate, endDate: addDays(b.startDate, 18) }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect((await annualFigures(person)).remaining).toBe(5);
    });

    it('refuses overlapping requests but allows adjacent ones and re-requesting after a cancel', async () => {
      const person = await onboard(acme, 'overlapx');
      const w = freshWeek(person);
      const first = await request(person, annual, w);
      expect(first.status).toBe(201);
      for (const other of [
        { startDate: w.endDate, endDate: addDays(w.endDate, 3) }, // shares the last day
        { startDate: addDays(w.startDate, -2), endDate: w.startDate }, // shares the first day
        { startDate: addDays(w.startDate, 1), endDate: addDays(w.startDate, 2) }, // inside
      ]) {
        const res = await request(person, unpaid, other);
        expect([res.status, errorBody(res).params]).toEqual([409, { field: 'dates' }]);
      }
      // the next Monday is free
      expect(
        (
          await request(person, unpaid, {
            startDate: addDays(w.startDate, 7),
            endDate: addDays(w.startDate, 8),
          })
        ).status,
      ).toBe(201);
      // cancelled requests do not block
      expect((await decide(person, first.body.id, 'cancel')).status).toBe(200);
      expect((await request(person, annual, w)).status).toBe(201);
    });

    it('splits a request over New Year across both years', async () => {
      const person = await onboard(acme, 'newyearx');
      // The coming New Year, or the one after when it is only days away. In January the turn of the test year
      // is more than two years ahead, which is too far.
      const year = today <= `${testYear - 1}-12-20` ? testYear - 1 : testYear;
      let start = `${year}-12-22`;
      while (weekday(start) !== 1) start = addDays(start, 1); // the Monday between 22 and 28 December
      const res = await request(person, annual, { startDate: start, endDate: addDays(start, 11) });
      expect(res.status).toBe(201);
      const thisYear = leaveBalancesSchema
        .parse((await balance(person, undefined, year)).body)
        .balances.find((b) => b.leaveTypeId === annual)!;
      const nextYear = leaveBalancesSchema
        .parse((await balance(person, undefined, year + 1)).body)
        .balances.find((b) => b.leaveTypeId === annual)!;
      expect(thisYear.pending + nextYear.pending).toBe(leaveRequestSchema.parse(res.body).days);
      expect(thisYear.pending).toBeGreaterThan(0);
      expect(nextYear.pending).toBeGreaterThan(0);
    });
  });

  describe('sick leave', () => {
    it('is approved immediately, never stores a reason and has no balance limit', async () => {
      const person = await onboard(acme, 'sickx');
      await manage(acme, person.employeeId, mia.employeeId);
      const res = await request(person, sick, freshWeek(person), { reason: 'Migraine and flu' });
      expect(res.status).toBe(201);
      const r = leaveRequestSchema.parse(res.body);
      expect(r).toMatchObject({ status: 'approved', reason: null });
      const row = await system.leaveRequest.findUniqueOrThrow({ where: { id: r.id } });
      expect(row.reason).toBeNull();
      expect(
        JSON.stringify(await system.auditLog.findMany({ where: { entityId: r.id } })),
      ).not.toMatch(/Migraine/);
      // 30 days of sick leave: no balance involved
      const long = await request(person, sick, {
        startDate: monday(10),
        endDate: addDays(monday(10), 40),
      });
      expect(long.status).toBe(201);
      expect((await annualFigures(person)).used).toBe(0);
    });

    it('only informs the manager', async () => {
      const person = await onboard(acme, 'informx');
      await manage(acme, person.employeeId, mia.employeeId);
      const res = await request(person, sick, freshWeek(person));
      const requestId = res.body.id as string;
      const items = await notificationsOf(mia);
      const note = items.find(
        (n) => n.type === 'leave.requested' && n.params.requestId === requestId,
      );
      expect(note?.params).toMatchObject({ autoApproved: true, employeeName: 'informx Test' });
      // the notification never names the type
      expect(JSON.stringify(note)).not.toMatch(/sick/i);
    });

    it('hides the type from colleagues only when the workspace chooses so', async () => {
      const person = await onboard(acme, 'sickhide');
      await manage(acme, person.employeeId, dan.employeeId); // dan's report; mia is above (scope team)
      const w = freshWeek(person);
      const created = await request(person, sick, w);
      const id = created.body.id as string;
      const seenBy = async (who: Member) => {
        const list = leaveRequestListSchema.parse(
          (await who.agent.get('/api/v1/leave/requests').query({ employeeId: person.employeeId }))
            .body,
        );
        return list.items.find((r) => r.id === id);
      };
      expect((await seenBy(mia))?.leaveType?.key).toBe('sick'); // default: visible
      await hr.agent.put('/api/v1/leave/settings').send({ hideSickTypeFromTeam: true });
      try {
        const masked = await seenBy(mia);
        expect(masked).toMatchObject({ masked: true, leaveType: null, status: 'approved' });
        expect((await seenBy(person))?.leaveType?.key).toBe('sick'); // the owner always sees it
        expect((await seenBy(hr))?.leaveType?.key).toBe('sick'); // scope "all" sees it
        // other types are never masked
        const other = await request(person, unpaid, freshWeek(person));
        const unmasked = leaveRequestListSchema
          .parse(
            (await mia.agent.get('/api/v1/leave/requests').query({ employeeId: person.employeeId }))
              .body,
          )
          .items.find((r) => r.id === other.body.id);
        expect(unmasked?.leaveType?.key).toBe('unpaid');
      } finally {
        await hr.agent.put('/api/v1/leave/settings').send({ hideSickTypeFromTeam: false });
      }
    });
  });

  describe('who else is away (docs/adr/0051-fewer-clicks.md)', () => {
    let lead: Person;
    let ann: Person; // asks for leave
    let bob: Person;
    let cleo: Person;
    let dora: Person;

    beforeAll(async () => {
      lead = await onboard(acme, 'teamlead', 'manager');
      ann = await onboard(acme, 'teamann');
      bob = await onboard(acme, 'teambob');
      cleo = await onboard(acme, 'teamcleo');
      dora = await onboard(acme, 'teamdora');
      for (const who of [ann, bob, cleo, dora]) {
        expect((await manage(acme, who.employeeId, lead.employeeId)).status).toBe(204);
      }
    });

    const previewTeam = async (who: Member, w: { startDate: string; endDate: string }) => {
      const res = await who.agent.post('/api/v1/leave/requests/preview').send(body(unpaid, w));
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      return leavePreviewSchema.parse(res.body).team;
    };
    const ask = async (who: Member, startDate: string, endDate: string, extra: object = {}) => {
      const res = await request(who, unpaid, { startDate, endDate }, extra);
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      return leaveRequestSchema.parse(res.body).id;
    };
    const away = async (who: Member, startDate: string, endDate: string, extra: object = {}) => {
      const id = await ask(who, startDate, endDate, extra);
      expect((await decide(lead, id, 'approve')).status).toBe(200);
      return id;
    };

    it('says how many teammates have approved leave on a counted day, and never who', async () => {
      const w = week(2);
      expect(await previewTeam(ann, w)).toEqual({ size: 3, away: 0 });
      await away(bob, addDays(w.startDate, 2), addDays(w.startDate, 2)); // the Wednesday only
      const res = await ann.agent.post('/api/v1/leave/requests/preview').send(body(unpaid, w));
      expect((res.body as { team: unknown }).team).toEqual({ size: 3, away: 1 });
      expect(JSON.stringify(res.body)).not.toContain(bob.employeeId);
      expect(JSON.stringify(res.body)).not.toContain('teambob');
      // the other days of that week are free
      expect(
        await previewTeam(ann, { startDate: w.startDate, endDate: addDays(w.startDate, 1) }),
      ).toEqual({ size: 3, away: 0 });
    });

    it('counts half days, and somebody with two requests once', async () => {
      const w = week(3);
      await away(dora, w.startDate, w.startDate, { halfDayStart: true });
      expect(await previewTeam(ann, w)).toEqual({ size: 3, away: 1 });
      await away(dora, addDays(w.startDate, 3), w.endDate);
      expect(await previewTeam(ann, w)).toEqual({ size: 3, away: 1 });
      await away(cleo, w.startDate, w.endDate);
      expect(await previewTeam(ann, w)).toEqual({ size: 3, away: 2 });
    });

    it('leaves out waiting, rejected and cancelled leave, other teams and other workspaces', async () => {
      const w = week(4);
      await ask(bob, w.startDate, w.endDate); // still waits
      const rejected = await ask(cleo, w.startDate, w.endDate);
      expect((await decide(lead, rejected, 'reject')).status).toBe(200);
      const cancelled = await away(dora, w.startDate, w.endDate);
      expect((await decide(lead, cancelled, 'cancel')).status).toBe(200);
      // somebody of another team, and the manager
      const other = await request(eve, unpaid, w);
      expect((await decide(dan, leaveRequestSchema.parse(other.body).id, 'approve')).status).toBe(
        403,
      );
      expect((await decide(hr, leaveRequestSchema.parse(other.body).id, 'approve')).status).toBe(
        200,
      );
      const own = await request(lead, unpaid, w);
      expect((await decide(hr, leaveRequestSchema.parse(own.body).id, 'approve')).status).toBe(200);
      // the same people in another workspace
      const foreign = await onboard(globex, 'teambob');
      const types = (await foreign.agent.get('/api/v1/leave/types')).body as {
        id: string;
        key: string;
      }[];
      const abroad = await request(foreign, types.find((t) => t.key === 'unpaid')!.id, w);
      expect(
        (await decide(globex.admin, leaveRequestSchema.parse(abroad.body).id, 'approve')).status,
      ).toBe(200);
      expect(await previewTeam(ann, w)).toEqual({ size: 3, away: 0 });
    });

    it('has no team without a manager or without anybody else there', async () => {
      const w = week(5);
      expect(await previewTeam(gus, w)).toBeNull(); // no manager
      const solo = await onboard(acme, 'teamsolo');
      expect((await manage(acme, solo.employeeId, ann.employeeId)).status).toBe(204);
      expect(await previewTeam(solo, w)).toBeNull(); // the only one who reports to ann
    });

    it('does not count people who left, and says nothing about fewer than three', async () => {
      const w = week(5);
      await away(cleo, w.startDate, w.endDate);
      expect(await previewTeam(ann, w)).toEqual({ size: 3, away: 1 });
      const res = await hr.agent.post(`/api/v1/employees/${cleo.employeeId}/deactivate`).send({});
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      // bob and dora are left: a number would tell ann who it is, one day after the other
      expect(await previewTeam(ann, w)).toBeNull();
      await away(bob, w.startDate, w.endDate);
      expect(await previewTeam(ann, w)).toBeNull();
    });
  });

  describe('who sees what', () => {
    it('shows people their own requests only, managers their subtree, HR everybody', async () => {
      const w = freshWeek(eve);
      const own = (await request(eve, unpaid, w)).body.id as string;
      const idsFor = async (who: Member, query: object = {}) =>
        leaveRequestListSchema
          .parse(
            (await who.agent.get('/api/v1/leave/requests').query({ pageSize: 100, ...query })).body,
          )
          .items.map((r) => r.id);
      expect(await idsFor(eve)).toContain(own);
      expect(await idsFor(gus)).not.toContain(own);
      expect(await idsFor(dan)).not.toContain(own); // a plain employee sees nobody else's
      expect(await idsFor(mia)).toContain(own); // eve is below mia
      expect(await idsFor(hr)).toContain(own);
      expect(await idsFor(globex.admin)).not.toContain(own);
    });

    it('shows the reason and comment only to the owner and to people who may decide', async () => {
      const person = await onboard(acme, 'reasonx');
      await manage(acme, person.employeeId, dan.employeeId); // approver is dan? no: dan is an employee
      await manage(acme, person.employeeId, mia.employeeId);
      const id = (await request(person, annual, freshWeek(person), { reason: 'Private matter' }))
        .body.id as string;
      const one = async (who: Member) =>
        leaveRequestListSchema
          .parse(
            (await who.agent.get('/api/v1/leave/requests').query({ employeeId: person.employeeId }))
              .body,
          )
          .items.find((r) => r.id === id);
      expect((await one(person))?.reason).toBe('Private matter');
      expect((await one(mia))?.reason).toBe('Private matter'); // direct manager may approve
      expect((await one(hr))?.reason).toBe('Private matter');
      // a viewer who can see but not decide: put the request owner two levels below mia
      const deep = await onboard(acme, 'reasondeep');
      await manage(acme, deep.employeeId, eve.employeeId);
      const deepId = (await request(deep, annual, freshWeek(deep), { reason: 'Deep secret' })).body
        .id as string;
      const seenByMia = leaveRequestListSchema
        .parse(
          (await mia.agent.get('/api/v1/leave/requests').query({ employeeId: deep.employeeId }))
            .body,
        )
        .items.find((r) => r.id === deepId);
      expect(seenByMia).toMatchObject({ reason: null, canApprove: false });
    });

    it('filters by status, dates and employee, and pages', async () => {
      const person = await onboard(acme, 'filterx');
      const w1 = freshWeek(person);
      const w2 = freshWeek(person);
      const a = (await request(person, annual, w1)).body.id as string;
      const b = (await request(person, unpaid, w2)).body.id as string;
      await decide(person, b, 'cancel');
      const list = async (q: object) =>
        leaveRequestListSchema.parse(
          (await person.agent.get('/api/v1/leave/requests').query(q)).body,
        );
      expect((await list({ status: 'cancelled' })).items.map((r) => r.id)).toEqual([b]);
      expect((await list({ status: 'pending' })).items.map((r) => r.id)).toEqual([a]);
      expect((await list({ from: w1.startDate, to: w1.endDate })).items.map((r) => r.id)).toEqual([
        a,
      ]);
      expect(
        (await list({ from: addDays(w1.endDate, 1), to: addDays(w1.endDate, 2) })).items,
      ).toEqual([]);
      // absences leave out what is rejected or cancelled, also from the total and the pages
      expect(await list({ absences: 'true', pageSize: 1 })).toMatchObject({
        total: 1,
        items: [{ id: a }],
      });
      expect((await list({ absences: 'true', pageSize: 1, page: 2 })).items).toEqual([]);
      expect((await list({ absences: 'true', status: 'cancelled' })).items).toEqual([]);
      expect((await list({ absences: 'false' })).total).toBe(2);
      const paged = await list({ pageSize: 1, page: 2 });
      expect(paged).toMatchObject({ total: 2, page: 2, pageSize: 1 });
      expect(paged.items).toHaveLength(1);
      // asking for somebody outside the scope yields nothing, not an error and not their data
      const other = leaveRequestListSchema.parse(
        (await person.agent.get('/api/v1/leave/requests').query({ employeeId: gus.employeeId }))
          .body,
      );
      expect(other.items).toEqual([]);
      for (const bad of [
        { status: 'deleted' },
        { page: 0 },
        { pageSize: 101 },
        { from: 'x' },
        { approvable: 'maybe' },
        { absences: 'maybe' },
      ]) {
        expect((await person.agent.get('/api/v1/leave/requests').query(bad)).status).toBe(400);
      }
    });
  });
});
