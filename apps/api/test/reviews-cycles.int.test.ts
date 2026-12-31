import {
  addDays,
  personalDataExportSchema,
  reviewCycleListSchema,
  reviewCycleSchema,
} from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { testDbUrls } from './db-urls.js';
import { errorBody, UNKNOWN } from './support/http-workspace.js';
import {
  acme,
  admin,
  api,
  assign,
  calibrate,
  dan,
  dates,
  globex,
  gus,
  hr,
  mia,
  move,
  moved,
  myReview,
  newCycle,
  notesOf,
  onboard,
  openCycle,
  ratingsFor,
  reopen,
  reviewsOf,
  ron,
  saveManager,
  saveSelf,
  setUpReviews,
  submitManager,
  submitSelf,
  system,
  today,
} from './support/reviews-workspace.js';

describe.skipIf(!testDbUrls())('performance reviews over HTTP (real database)', () => {
  setUpReviews();

  describe('managing cycles', () => {
    it('lets HR and the administrator create a draft cycle, nobody else', async () => {
      const made = reviewCycleSchema.parse(
        (await hr.agent.post(`${api}/reviews/cycles`).send({ name: ' H2 2026 ', ...dates })).body,
      );
      expect(made).toMatchObject({
        name: 'H2 2026',
        status: 'draft',
        competencies: [],
        progress: null,
        canManage: true,
      });
      expect(
        (await admin.agent.post(`${api}/reviews/cycles`).send({ name: 'By admin', ...dates }))
          .status,
      ).toBe(201);
      for (const who of [mia, dan, ron, gus]) {
        const res = await who.agent
          .post(`${api}/reviews/cycles`)
          .send({ name: 'Sneaky', ...dates });
        expect([res.status, errorBody(res).code], who.email).toEqual([403, 'FORBIDDEN']);
      }
    });

    it.each([
      ['no name', { name: ' ' }],
      ['a long name', { name: 'x'.repeat(81) }],
      ['a period that ends before it starts', { periodEnd: '2025-12-31' }],
      ['a manager deadline before the self deadline', { managerDue: addDays(today, 1) }],
      ['a bad date', { selfDue: '1.2.2027' }],
      ['unknown fields', { status: 'open' }],
    ])('refuses a cycle with %s', async (_label, change) => {
      const res = await hr.agent
        .post(`${api}/reviews/cycles`)
        .send({ name: 'x', ...dates, ...change });
      expect([res.status, errorBody(res).code]).toEqual([400, 'VALIDATION_FAILED']);
    });

    it('copies the competencies of an earlier cycle, and refuses an unknown source', async () => {
      const first = await newCycle({}, ['Teamwork', 'Delivery', 'Ownership']);
      const copy = reviewCycleSchema.parse(
        (
          await hr.agent
            .post(`${api}/reviews/cycles`)
            .send({ name: 'Copy', ...dates, copyFromCycleId: first.id })
        ).body,
      );
      expect(copy.competencies.map((c) => c.name)).toEqual(['Teamwork', 'Delivery', 'Ownership']);
      expect(copy.competencies[0]!.id).not.toBe(first.competencies[0]!.id);
      const bad = await hr.agent
        .post(`${api}/reviews/cycles`)
        .send({ name: 'x', ...dates, copyFromCycleId: UNKNOWN });
      expect([bad.status, errorBody(bad).details?.[0]?.code]).toEqual([400, 'unknown_cycle']);
    });

    it('edits the dates and the competencies of a draft', async () => {
      const cycle = await newCycle({}, ['Teamwork']);
      const edited = reviewCycleSchema.parse(
        (
          await hr.agent
            .patch(`${api}/reviews/cycles/${cycle.id}`)
            .send({ name: 'Renamed', selfDue: addDays(today, 5) })
        ).body,
      );
      expect(edited).toMatchObject({ name: 'Renamed', selfDue: addDays(today, 5) });
      const badDates = await hr.agent
        .patch(`${api}/reviews/cycles/${cycle.id}`)
        .send({ selfDue: addDays(today, 40) });
      expect([badDates.status, errorBody(badDates).details?.[0]?.code]).toEqual([
        400,
        'end_before_start',
      ]);
      const id = cycle.competencies[0]!.id;
      const renamed = reviewCycleSchema.parse(
        (
          await hr.agent
            .patch(`${api}/reviews/cycles/${cycle.id}/competencies/${id}`)
            .send({ name: 'Collaboration', description: ' Works well ' })
        ).body,
      );
      expect(renamed.competencies[0]).toMatchObject({
        name: 'Collaboration',
        description: 'Works well',
      });
      const removed = reviewCycleSchema.parse(
        (await hr.agent.delete(`${api}/reviews/cycles/${cycle.id}/competencies/${id}`)).body,
      );
      expect(removed.competencies).toEqual([]);
      for (const res of [
        await hr.agent.delete(`${api}/reviews/cycles/${cycle.id}/competencies/${UNKNOWN}`),
        await hr.agent
          .patch(`${api}/reviews/cycles/${cycle.id}/competencies/${UNKNOWN}`)
          .send({ name: 'x' }),
        await hr.agent.patch(`${api}/reviews/cycles/${UNKNOWN}`).send({ name: 'x' }),
        await hr.agent.delete(`${api}/reviews/cycles/${UNKNOWN}`),
      ]) {
        expect([res.status, errorBody(res).code]).toEqual([404, 'NOT_FOUND']);
      }
    });

    it('refuses duplicate competency names, more than twelve, and bad input', async () => {
      const cycle = await newCycle({}, ['Teamwork']);
      const dup = await hr.agent
        .post(`${api}/reviews/cycles/${cycle.id}/competencies`)
        .send({ name: 'TEAMWORK' });
      expect([dup.status, errorBody(dup).params?.field]).toEqual([409, 'name']);
      for (let n = 2; n <= 12; n += 1) {
        expect(
          (
            await hr.agent
              .post(`${api}/reviews/cycles/${cycle.id}/competencies`)
              .send({ name: `C${n}` })
          ).status,
        ).toBe(201);
      }
      const many = await hr.agent
        .post(`${api}/reviews/cycles/${cycle.id}/competencies`)
        .send({ name: 'C13' });
      expect([many.status, errorBody(many).details?.[0]?.code]).toEqual([400, 'too_many']);
      for (const body of [
        { name: ' ' },
        { name: 'x'.repeat(61) },
        { name: 'x', description: 'x'.repeat(301) },
        { name: 'x', weight: 3 },
      ]) {
        const res = await hr.agent
          .post(`${api}/reviews/cycles/${cycle.id}/competencies`)
          .send(body);
        expect([res.status, errorBody(res).code], JSON.stringify(body)).toEqual([
          400,
          'VALIDATION_FAILED',
        ]);
      }
    });

    it('deletes a draft, and refuses to change a cycle that has opened', async () => {
      const draft = await newCycle();
      expect((await hr.agent.delete(`${api}/reviews/cycles/${draft.id}`)).status).toBe(204);
      expect((await hr.agent.delete(`${api}/reviews/cycles/${draft.id}`)).status).toBe(404);
      const open = await openCycle();
      for (const res of [
        await hr.agent.patch(`${api}/reviews/cycles/${open.id}`).send({ name: 'Late' }),
        await hr.agent.delete(`${api}/reviews/cycles/${open.id}`),
        await hr.agent.post(`${api}/reviews/cycles/${open.id}/competencies`).send({ name: 'Late' }),
        await hr.agent
          .patch(`${api}/reviews/cycles/${open.id}/competencies/${open.competencies[0]!.id}`)
          .send({ name: 'Late' }),
        await hr.agent.delete(
          `${api}/reviews/cycles/${open.id}/competencies/${open.competencies[0]!.id}`,
        ),
      ]) {
        expect([res.status, errorBody(res).params?.field]).toEqual([409, 'status']);
      }
    });

    it('moves a cycle one step forward only', async () => {
      const cycle = await newCycle();
      for (const step of ['calibrate', 'close'] as const) {
        const res = await move(hr, cycle.id, step);
        expect([res.status, errorBody(res).params?.field], step).toEqual([409, 'status']);
      }
      expect((await moved(cycle.id, 'open')).status).toBe('open');
      expect([
        (await move(hr, cycle.id, 'open')).status,
        (await move(hr, cycle.id, 'close')).status,
      ]).toEqual([409, 409]);
      expect((await moved(cycle.id, 'calibrate')).status).toBe('calibration');
      expect((await move(hr, cycle.id, 'calibrate')).status).toBe(409);
      expect((await moved(cycle.id, 'close')).status).toBe('closed');
      expect((await move(hr, cycle.id, 'close')).status).toBe(409);
      expect((await move(hr, UNKNOWN, 'open')).status).toBe(404);
    });

    it('refuses to open a cycle without competencies, and lets only cycle managers move it', async () => {
      const empty = await newCycle({}, []);
      const res = await move(hr, empty.id, 'open');
      expect([res.status, errorBody(res).details?.[0]?.code]).toEqual([400, 'no_competencies']);
      expect(
        reviewCycleSchema.parse((await hr.agent.get(`${api}/reviews/cycles/${empty.id}`)).body)
          .status,
      ).toBe('draft');
      const cycle = await newCycle();
      for (const who of [mia, dan, ron]) {
        const denied = await move(who, cycle.id, 'open');
        expect([denied.status, errorBody(denied).code], who.email).toEqual([403, 'FORBIDDEN']);
      }
    });

    it('hides draft cycles from everybody who does not manage cycles', async () => {
      const draft = await newCycle({ name: 'Secret draft' });
      for (const who of [mia, dan, ron, gus]) {
        const res = await who.agent.get(`${api}/reviews/cycles/${draft.id}`);
        expect([res.status, errorBody(res).code], who.email).toEqual([404, 'NOT_FOUND']);
        const list = reviewCycleListSchema.parse(
          (await who.agent.get(`${api}/reviews/cycles`)).body,
        );
        expect(
          list.items.map((c) => c.id),
          who.email,
        ).not.toContain(draft.id);
      }
      const asHr = reviewCycleListSchema.parse((await hr.agent.get(`${api}/reviews/cycles`)).body);
      expect(asHr.items.map((c) => c.id)).toContain(draft.id);
    });
  });

  describe('opening a cycle', () => {
    it('creates a review for every active employee who had started, and tells them', async () => {
      const late = await onboard(acme, 'late', 'employee', { hireDate: '2099-01-01' });
      await onboard(acme, 'early', 'employee', { hireDate: '2020-01-01' });
      const gone = await onboard(acme, 'gone');
      await hr.agent
        .post(`${api}/employees/${gone.employeeId}/deactivate`)
        .send({ terminationDate: today });
      const cycle = await openCycle();
      const all = await reviewsOf(hr, { cycleId: cycle.id, box: 'all' });
      const names = all.items.map((r) => r.employee.firstName);
      expect(names).toEqual(expect.arrayContaining(['dan', 'eve', 'gus', 'hrx', 'mia', 'ron']));
      expect(names).toContain('early'); // started before the period ended
      expect(names).not.toContain('late'); // starts after the period
      expect(names).not.toContain('gone'); // no longer active
      const asHr = reviewCycleSchema.parse(
        (await hr.agent.get(`${api}/reviews/cycles/${cycle.id}`)).body,
      );
      expect(asHr.progress).toEqual({
        total: all.total,
        selfSubmitted: 0,
        managerSubmitted: 0,
        calibrated: 0,
        released: 0,
      });
      const note = (await notesOf(dan)).find(
        (n) => n.type === 'review.cycle_opened' && n.params.cycleId === cycle.id,
      );
      expect(note?.params).toEqual({ cycleId: cycle.id });
      expect(
        await system.review.count({ where: { cycleId: cycle.id, employeeId: late.employeeId } }),
      ).toBe(0);
    });

    it('shows employees only cycles that have a review for them, without progress figures', async () => {
      const cycle = await openCycle();
      const asDan = reviewCycleSchema.parse(
        (await dan.agent.get(`${api}/reviews/cycles/${cycle.id}`)).body,
      );
      expect(asDan).toMatchObject({ status: 'open', progress: null, canManage: false });
      expect(asDan.competencies.map((c) => c.name)).toEqual(['Teamwork', 'Delivery']);
      const list = reviewCycleListSchema.parse((await dan.agent.get(`${api}/reviews/cycles`)).body);
      expect(list.items.map((c) => c.id)).toContain(cycle.id);
      expect((await globex.admin.agent.get(`${api}/reviews/cycles/${cycle.id}`)).status).toBe(404);
    });

    it('gives a person a review in a cycle only once, even if two people open it at once', async () => {
      const cycle = await newCycle();
      const results = await Promise.all([
        move(hr, cycle.id, 'open'),
        move(admin, cycle.id, 'open'),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      const counts = await system.review.groupBy({
        by: ['employeeId'],
        where: { cycleId: cycle.id },
        _count: { _all: true },
      });
      expect(counts.every((c) => c._count._all === 1)).toBe(true);
    });
  });

  describe('lists and overdue flags', () => {
    it('lists my reviews, my team’s reviews and all reviews, each for who may see them', async () => {
      const cycle = await openCycle();
      const mine = await reviewsOf(dan, { cycleId: cycle.id });
      expect(mine.items.map((r) => r.employee.firstName)).toEqual(['dan']);
      const team = await reviewsOf(mia, { cycleId: cycle.id, box: 'team' });
      expect(team.items.map((r) => r.employee.firstName).sort()).toEqual(['dan', 'eve']);
      expect(
        (await reviewsOf(mia, { cycleId: cycle.id })).items.map((r) => r.employee.firstName),
      ).toEqual(['mia']);
      expect((await reviewsOf(dan, { cycleId: cycle.id, box: 'team' })).items).toEqual([]);
      expect((await reviewsOf(ron, { cycleId: cycle.id, box: 'team' })).items).toEqual([]);
      const all = await reviewsOf(hr, { cycleId: cycle.id, box: 'all' });
      expect(all.total).toBeGreaterThanOrEqual(7);
      expect((await reviewsOf(admin, { cycleId: cycle.id, box: 'all' })).total).toBe(all.total);
      for (const who of [mia, dan, ron]) {
        const res = await who.agent.get(`${api}/reviews`).query({ box: 'all' });
        expect([res.status, errorBody(res).code], who.email).toEqual([403, 'FORBIDDEN']);
      }
      // HR's team box lists everybody except themself
      const hrTeam = await reviewsOf(hr, { cycleId: cycle.id, box: 'team' });
      expect(hrTeam.items.map((r) => r.employee.firstName)).not.toContain('hrx');
    });

    it('pages the list and refuses bad queries', async () => {
      const cycle = await openCycle();
      const page = await reviewsOf(hr, { cycleId: cycle.id, box: 'all', pageSize: 3, page: 2 });
      expect(page.items).toHaveLength(3);
      expect(page.total).toBeGreaterThan(3);
      for (const query of [{ box: 'everyone' }, { cycleId: 'x' }, { pageSize: 101 }, { page: 0 }]) {
        const res = await hr.agent.get(`${api}/reviews`).query(query);
        expect([res.status, errorBody(res).code], JSON.stringify(query)).toEqual([
          400,
          'VALIDATION_FAILED',
        ]);
      }
    });

    it('flags unsubmitted parts as overdue after their deadline, only while the cycle is open', async () => {
      const cycle = await openCycle({
        selfDue: addDays(today, -10),
        managerDue: addDays(today, -5),
      });
      const id = await myReview(dan, cycle.id);
      const asDan = (await reviewsOf(dan, { cycleId: cycle.id })).items[0]!;
      expect(asDan).toMatchObject({ selfOverdue: true, managerOverdue: null }); // the employee does not see the manager's state
      const asMia = (await reviewsOf(mia, { cycleId: cycle.id, box: 'team' })).items.find(
        (r) => r.id === id,
      )!;
      expect(asMia).toMatchObject({ selfOverdue: true, managerOverdue: true });
      await submitSelf(dan, id).catch(() => undefined);
      await saveSelf(dan, id, { ratings: ratingsFor(cycle) });
      await submitSelf(dan, id);
      expect((await reviewsOf(dan, { cycleId: cycle.id })).items[0]!.selfOverdue).toBe(false);
      await moved(cycle.id, 'calibrate');
      expect(
        (await reviewsOf(mia, { cycleId: cycle.id, box: 'team' })).items.every(
          (r) => !r.managerOverdue,
        ),
      ).toBe(true);
    });
  });

  describe('audit and privacy', () => {
    it('audits cycle steps, calibrations and reopenings with ids, never ratings or texts', async () => {
      const cycle = await newCycle({ name: 'Audited-Cycle-Name' }, ['Audited-Competency']);
      await moved(cycle.id, 'open');
      const id = await myReview(dan, cycle.id);
      await saveSelf(dan, id, {
        ratings: ratingsFor(cycle, 3, 'Audit-Comment'),
        summary: 'Audit-Summary',
      });
      await submitSelf(dan, id);
      await saveManager(mia, id, {
        ratings: ratingsFor(cycle, 4),
        summary: 'Audit-Manager',
        overallRating: 4,
      });
      await submitManager(mia, id);
      await reopen(hr, id, 'self');
      await moved(cycle.id, 'calibrate');
      await calibrate(hr, id, 5);
      await moved(cycle.id, 'close');
      const entries = await system.auditLog.findMany({
        where: { tenantId: acme.tenantId, action: { startsWith: 'review.' } },
      });
      expect([...new Set(entries.map((e) => e.action))]).toEqual(
        expect.arrayContaining([
          'review.cycle_created',
          'review.competency_added',
          'review.cycle_status',
          'review.reopened',
          'review.calibrated',
        ]),
      );
      expect(JSON.stringify(entries)).not.toMatch(/Audit-|Audited/);
      expect(
        entries.find((e) => e.action === 'review.calibrated' && e.entityId === id)?.after,
      ).toEqual({ cleared: false });
      expect(
        entries.find((e) => e.action === 'review.reopened' && e.entityId === id)?.after,
      ).toEqual({ part: 'self' });
    });

    it('exports a person’s reviews: their own part always, the manager part only once released', async () => {
      const person = await onboard(acme, 'exporter');
      await assign(person, mia.employeeId);
      const open = await openCycle({ name: 'Exported open' });
      const openId = await myReview(person, open.id);
      await saveSelf(person, openId, {
        ratings: ratingsFor(open, 3, 'my comment'),
        summary: 'my own words',
      });
      await saveManager(mia, openId, {
        ratings: ratingsFor(open, 5),
        summary: 'secret manager words',
        overallRating: 5,
      });
      const doc = personalDataExportSchema.parse(
        (await person.agent.get(`${api}/privacy/export`)).body,
      );
      const entry = doc.reviews.find((r) => r.cycle === 'Exported open')!;
      expect(entry.self).toMatchObject({ summary: 'my own words', submittedAt: null });
      expect(entry.self?.ratings).toEqual([
        { competency: 'Teamwork', score: 3, comment: 'my comment' },
        { competency: 'Delivery', score: 3, comment: 'my comment' },
      ]);
      expect(entry.released).toBeNull();
      expect(JSON.stringify(doc)).not.toContain('secret manager words');

      await submitSelf(person, openId);
      await submitManager(mia, openId);
      await moved(open.id, 'calibrate');
      await calibrate(hr, openId, 4);
      await moved(open.id, 'close');
      const after = personalDataExportSchema.parse(
        (await person.agent.get(`${api}/privacy/export`)).body,
      );
      const released = after.reviews.find((r) => r.cycle === 'Exported open')!.released!;
      expect(released).toMatchObject({ summary: 'secret manager words', finalRating: 4 });
      expect(released.ratings.map((r) => r.score)).toEqual([5, 5]);
    });

    it('erases the reviews about a former employee, and keeps everybody else’s', async () => {
      const leaver = await onboard(acme, 'erasable');
      const cycle = await openCycle({ name: 'Erase cycle' });
      const id = await myReview(leaver, cycle.id);
      await saveSelf(leaver, id, { ratings: ratingsFor(cycle, 2), summary: 'erase me' });
      const keep = await myReview(dan, cycle.id);
      expect(
        (
          await hr.agent
            .post(`${api}/employees/${leaver.employeeId}/deactivate`)
            .send({ terminationDate: today })
        ).status,
      ).toBe(200);
      const erased = await hr.agent
        .post(`${api}/privacy/erase/${leaver.employeeId}`)
        .send({ confirm: true });
      expect(erased.status, JSON.stringify(erased.body)).toBeLessThan(300);
      expect(await system.review.count({ where: { employeeId: leaver.employeeId } })).toBe(0);
      expect(await system.reviewRating.count({ where: { reviewId: id } })).toBe(0);
      expect(await system.review.findUnique({ where: { id: keep } })).not.toBeNull();
    });
  });

  describe('tenant isolation and database rules', () => {
    it('keeps another workspace away from cycles and reviews, in lists and in every write', async () => {
      const cycle = await openCycle();
      const id = await myReview(dan, cycle.id);
      const x = globex.admin;
      const outsider = await onboard(globex, 'neighbour');
      expect((await reviewsOf(x, { box: 'all' })).items.map((r) => r.id)).not.toContain(id);
      for (const res of [
        await x.agent.get(`${api}/reviews/cycles/${cycle.id}`),
        await x.agent.patch(`${api}/reviews/cycles/${cycle.id}`).send({ name: 'Mine' }),
        await x.agent.delete(`${api}/reviews/cycles/${cycle.id}`),
        await move(x, cycle.id, 'calibrate'),
        await x.agent.post(`${api}/reviews/cycles/${cycle.id}/competencies`).send({ name: 'x' }),
        await x.agent.get(`${api}/reviews/${id}`),
        await calibrate(x, id, 3),
        await reopen(x, id, 'self'),
        await saveManager(x, id, { ratings: [] }),
        await saveSelf(outsider, id, { ratings: [] }),
        await submitSelf(outsider, id),
      ]) {
        expect([res.status, errorBody(res).code]).toEqual([404, 'NOT_FOUND']);
      }
      expect(await system.reviewCycle.findUnique({ where: { id: cycle.id } })).not.toBeNull();
    });

    it('enforces the rules in the database when the application is bypassed', async () => {
      const t = acme.tenantId;
      const cycleBase = {
        tenantId: t,
        name: 'Rules',
        periodStart: new Date('2026-01-01'),
        periodEnd: new Date('2026-06-30'),
        selfDue: new Date('2026-07-15'),
        managerDue: new Date('2026-07-31'),
      };
      const refuseCycle = (data: object) =>
        expect(
          system.reviewCycle.create({ data: { ...cycleBase, ...data } as never }),
        ).rejects.toThrow();
      await refuseCycle({ status: 'archived' });
      await refuseCycle({ name: '' });
      await refuseCycle({ name: 'x'.repeat(81) });
      await refuseCycle({ periodEnd: new Date('2025-01-01') });
      await refuseCycle({ managerDue: new Date('2026-07-01') });
      const cycle = await system.reviewCycle.create({ data: cycleBase });
      const comp = await system.reviewCompetency.create({
        data: { tenantId: t, cycleId: cycle.id, name: 'C' },
      });
      await expect(
        system.reviewCompetency.create({ data: { tenantId: t, cycleId: cycle.id, name: '' } }),
      ).rejects.toThrow();
      const reviewBase = { tenantId: t, cycleId: cycle.id, employeeId: gus.employeeId };
      const refuseReview = (data: object) =>
        expect(
          system.review.create({ data: { ...reviewBase, ...data } as never }),
        ).rejects.toThrow();
      await refuseReview({ overallRating: 6 });
      await refuseReview({ overallRating: 0 });
      await refuseReview({ calibratedRating: 6 });
      await refuseReview({ selfSummary: 'x'.repeat(2001) });
      await refuseReview({ releasedAt: new Date() }); // released without a submitted manager part
      const review = await system.review.create({ data: reviewBase });
      await expect(system.review.create({ data: reviewBase })).rejects.toThrow(); // one per employee and cycle
      const ratingBase = {
        tenantId: t,
        reviewId: review.id,
        competencyId: comp.id,
        part: 'self',
        score: 3,
      };
      const refuseRating = (data: object) =>
        expect(
          system.reviewRating.create({ data: { ...ratingBase, ...data } as never }),
        ).rejects.toThrow();
      await refuseRating({ score: 0 });
      await refuseRating({ score: 6 });
      await refuseRating({ part: 'peer' });
      await refuseRating({ comment: 'x'.repeat(501) });
      const other = await system.reviewCycle.create({ data: { ...cycleBase, name: 'Other' } });
      const foreign = await system.reviewCompetency.create({
        data: { tenantId: t, cycleId: other.id, name: 'Foreign' },
      });
      await refuseRating({ competencyId: foreign.id }); // a competency of another cycle
      await system.reviewRating.create({ data: ratingBase });
      await refuseRating({}); // the same part twice
    });
  });
});
