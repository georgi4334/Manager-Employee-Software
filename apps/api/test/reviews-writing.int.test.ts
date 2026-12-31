import { reviewCycleSchema, reviewDetailSchema } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { testDbUrls } from './db-urls.js';
import { errorBody, UNKNOWN } from './support/http-workspace.js';
import {
  admin,
  api,
  calibrate,
  dan,
  detail,
  eve,
  globex,
  gus,
  hr,
  mia,
  moved,
  myReview,
  notesOf,
  openCycle,
  ratingsFor,
  reopen,
  reviewsOf,
  ron,
  saveManager,
  saveSelf,
  setUpReviews,
  submitBoth,
  submitManager,
  submitSelf,
} from './support/reviews-workspace.js';

describe.skipIf(!testDbUrls())('performance reviews over HTTP (real database)', () => {
  setUpReviews();

  describe('the self-review', () => {
    it('is written by the employee, saved as a draft, and read back', async () => {
      const cycle = await openCycle();
      const id = await myReview(dan, cycle.id);
      const first = reviewDetailSchema.parse(
        (
          await saveSelf(dan, id, {
            ratings: [{ competencyId: cycle.competencies[0]!.id, score: 3, comment: ' fine ' }],
            summary: ' Good year ',
          })
        ).body,
      );
      expect(first.self).toEqual({
        ratings: [{ competencyId: cycle.competencies[0]!.id, score: 3, comment: 'fine' }],
        summary: 'Good year',
        submittedAt: null,
      });
      expect(first).toMatchObject({
        canWriteSelf: true,
        canWriteManager: false,
        selfSubmitted: false,
      });
      // saving again replaces the draft
      const second = reviewDetailSchema.parse(
        (await saveSelf(dan, id, { ratings: ratingsFor(cycle, 5) })).body,
      );
      expect(second.self?.ratings).toHaveLength(2);
      expect(second.self?.summary).toBeNull();
    });

    it('needs every competency to be scored before it can be submitted, and then locks', async () => {
      const cycle = await openCycle();
      const id = await myReview(dan, cycle.id);
      await saveSelf(dan, id, { ratings: [{ competencyId: cycle.competencies[0]!.id, score: 3 }] });
      const early = await submitSelf(dan, id);
      expect([early.status, errorBody(early).details?.[0]?.code]).toEqual([400, 'incomplete']);
      await saveSelf(dan, id, { ratings: ratingsFor(cycle, 4) });
      const done = reviewDetailSchema.parse((await submitSelf(dan, id)).body);
      expect(done).toMatchObject({ selfSubmitted: true, canWriteSelf: false });
      expect(done.self?.submittedAt).toEqual(expect.any(String));
      for (const res of [await saveSelf(dan, id, { ratings: [] }), await submitSelf(dan, id)]) {
        expect([res.status, errorBody(res).params?.field]).toEqual([409, 'submitted']);
      }
    });

    it.each([
      ['a score of 0', { ratings: [{ score: 0 }] }],
      ['a score of 6', { ratings: [{ score: 6 }] }],
      ['a fractional score', { ratings: [{ score: 2.5 }] }],
      ['a long comment', { ratings: [{ score: 3, comment: 'x'.repeat(501) }] }],
      ['a long summary', { ratings: [], summary: 'x'.repeat(2001) }],
      ['an overall rating', { ratings: [], overallRating: 3 }],
      ['two ratings for one competency', { dup: true }],
    ])('refuses %s', async (_label, shape) => {
      const cycle = await openCycle();
      const id = await myReview(dan, cycle.id);
      const c = cycle.competencies[0]!.id;
      const body =
        'dup' in shape
          ? {
              ratings: [
                { competencyId: c, score: 3 },
                { competencyId: c, score: 4 },
              ],
            }
          : {
              ...shape,
              ...(shape.ratings
                ? { ratings: shape.ratings.map((r) => ({ competencyId: c, ...r })) }
                : {}),
            };
      const res = await saveSelf(dan, id, body);
      expect([res.status, errorBody(res).code]).toEqual([400, 'VALIDATION_FAILED']);
    });

    it('refuses a competency of another cycle', async () => {
      const a = await openCycle();
      const b = await openCycle();
      const id = await myReview(dan, a.id);
      const res = await saveSelf(dan, id, {
        ratings: [{ competencyId: b.competencies[0]!.id, score: 3 }],
      });
      expect([res.status, errorBody(res).details?.[0]?.code]).toEqual([400, 'unknown_competency']);
    });

    it('can only be written by the employee on their own review', async () => {
      const cycle = await openCycle();
      const id = await myReview(dan, cycle.id);
      for (const who of [mia, hr, admin]) {
        const res = await saveSelf(who, id, { ratings: [] });
        expect([res.status, errorBody(res).code], who.email).toEqual([403, 'FORBIDDEN']);
        expect((await submitSelf(who, id)).status, who.email).toBe(403);
      }
      for (const who of [eve, ron, gus]) {
        expect((await saveSelf(who, id, { ratings: [] })).status, who.email).toBe(404);
      }
      expect((await saveSelf(dan, UNKNOWN, { ratings: [] })).status).toBe(404);
    });

    it('is kept from the manager and HR until it is submitted', async () => {
      const cycle = await openCycle();
      const id = await myReview(dan, cycle.id);
      await saveSelf(dan, id, { ratings: ratingsFor(cycle, 2), summary: 'Draft thoughts' });
      for (const who of [mia, hr, admin]) {
        const d = await detail(who, id);
        expect(d.self, `${who.email} before submit`).toBeNull();
        expect(JSON.stringify(d)).not.toContain('Draft thoughts');
      }
      await submitSelf(dan, id);
      for (const who of [mia, hr, admin]) {
        expect((await detail(who, id)).self?.summary, `${who.email} after submit`).toBe(
          'Draft thoughts',
        );
      }
    });

    it('is invisible to colleagues, to other managers and to other workspaces', async () => {
      const cycle = await openCycle();
      const id = await myReview(dan, cycle.id);
      for (const who of [eve, ron, gus, globex.admin]) {
        const res = await who.agent.get(`${api}/reviews/${id}`);
        expect([res.status, errorBody(res).code], who.email).toEqual([404, 'NOT_FOUND']);
      }
      expect(
        (await reviewsOf(gus, { cycleId: cycle.id })).items.map((r) => r.employee.firstName),
      ).toEqual(['gus']);
    });

    it('is locked once the cycle is in calibration', async () => {
      const cycle = await openCycle();
      const id = await myReview(dan, cycle.id);
      await moved(cycle.id, 'calibrate');
      const res = await saveSelf(dan, id, { ratings: [] });
      expect([res.status, errorBody(res).params?.field]).toEqual([409, 'status']);
    });
  });

  describe('the manager review', () => {
    it('is written by the manager of the employee, and needs an overall rating to be submitted', async () => {
      const cycle = await openCycle();
      const id = await myReview(dan, cycle.id);
      const draft = reviewDetailSchema.parse(
        (
          await saveManager(mia, id, {
            ratings: ratingsFor(cycle, 4, 'solid'),
            summary: ' Strong ',
          })
        ).body,
      );
      expect(draft.manager).toMatchObject({
        summary: 'Strong',
        overallRating: null,
        author: { id: mia.employeeId },
        submittedAt: null,
      });
      expect(draft).toMatchObject({ canWriteManager: true });
      const noOverall = await submitManager(mia, id);
      expect([noOverall.status, errorBody(noOverall).details?.[0]?.code]).toEqual([
        400,
        'required',
      ]);
      await saveManager(mia, id, { ratings: ratingsFor(cycle, 4), overallRating: 4 });
      const incomplete = await saveManager(mia, id, {
        ratings: [{ competencyId: cycle.competencies[0]!.id, score: 4 }],
        overallRating: 4,
      });
      expect(incomplete.status).toBe(200);
      const missing = await submitManager(mia, id);
      expect([missing.status, errorBody(missing).details?.[0]?.code]).toEqual([400, 'incomplete']);
      await saveManager(mia, id, { ratings: ratingsFor(cycle, 5), overallRating: 5 });
      const done = reviewDetailSchema.parse((await submitManager(mia, id)).body);
      expect(done.manager).toMatchObject({ overallRating: 5, submittedAt: expect.any(String) });
      expect(done.canWriteManager).toBe(false);
      for (const res of [
        await saveManager(mia, id, { ratings: [] }),
        await submitManager(mia, id),
      ]) {
        expect([res.status, errorBody(res).params?.field]).toEqual([409, 'submitted']);
      }
    });

    it('keeps the overall rating when only the texts are saved', async () => {
      const cycle = await openCycle();
      const id = await myReview(eve, cycle.id);
      await saveManager(mia, id, { ratings: [], overallRating: 3 });
      const again = reviewDetailSchema.parse(
        (await saveManager(mia, id, { ratings: ratingsFor(cycle, 3), summary: 'More' })).body,
      );
      expect(again.manager?.overallRating).toBe(3);
      const bad = await saveManager(mia, id, { ratings: [], overallRating: 6 });
      expect(bad.status).toBe(400);
    });

    it('is written only by people with authority over the employee', async () => {
      const cycle = await openCycle();
      const id = await myReview(dan, cycle.id);
      // no permission at all
      for (const who of [dan, eve, gus]) {
        const res = await saveManager(who, id, { ratings: [] });
        expect([res.status, errorBody(res).code], who.email).toEqual([403, 'FORBIDDEN']);
      }
      // a manager outside the line cannot even see the review
      expect((await saveManager(ron, id, { ratings: [] })).status).toBe(404);
      // HR and the administrator may write for anyone
      expect(
        (await saveManager(hr, id, { ratings: ratingsFor(cycle, 3), overallRating: 3 })).status,
      ).toBe(200);
      expect((await saveManager(admin, id, { ratings: ratingsFor(cycle, 4) })).status).toBe(200);
    });

    it('is never written by the person it is about, whatever their role', async () => {
      const cycle = await openCycle();
      for (const who of [hr, mia, admin]) {
        const id = await myReview(who, cycle.id);
        const res = await saveManager(who, id, { ratings: ratingsFor(cycle, 5), overallRating: 5 });
        expect([res.status, errorBody(res).code], who.email).toEqual([403, 'FORBIDDEN']);
        expect((await submitManager(who, id)).status, who.email).toBe(403);
      }
    });

    it('is hidden from the employee, and from others until submitted', async () => {
      const cycle = await openCycle();
      const id = await myReview(dan, cycle.id);
      await saveManager(mia, id, {
        ratings: ratingsFor(cycle, 2),
        summary: 'Manager draft',
        overallRating: 2,
      });
      expect((await detail(dan, id)).manager).toBeNull();
      expect((await detail(mia, id)).manager?.summary).toBe('Manager draft');
      for (const who of [hr, admin]) expect((await detail(who, id)).manager, who.email).toBeNull();
      await submitManager(mia, id);
      for (const who of [hr, admin, mia])
        expect((await detail(who, id)).manager?.summary, who.email).toBe('Manager draft');
      const asDan = await detail(dan, id);
      expect(asDan.manager).toBeNull();
      expect(asDan.managerSubmitted).toBeNull(); // the employee does not even learn that it is done
      expect(asDan.finalRating).toBeNull();
      expect(JSON.stringify(asDan)).not.toContain('Manager draft');
    });
  });

  describe('calibration', () => {
    it('is the work of HR and the administrator, after the cycle moved to calibration', async () => {
      const cycle = await openCycle();
      const id = await submitBoth(cycle, dan, mia, 3);
      const early = await calibrate(hr, id, 5);
      expect([early.status, errorBody(early).params?.field]).toEqual([409, 'status']);
      await moved(cycle.id, 'calibrate');
      for (const who of [mia, dan, eve, ron]) {
        const res = await calibrate(who, id, 5);
        expect([res.status, errorBody(res).code], who.email).toEqual([403, 'FORBIDDEN']);
      }
      const d = reviewDetailSchema.parse((await calibrate(hr, id, 5)).body);
      expect(d).toMatchObject({ calibratedRating: 5, canCalibrate: true });
      expect(reviewDetailSchema.parse((await calibrate(admin, id, 2)).body).calibratedRating).toBe(
        2,
      );
      expect(
        reviewDetailSchema.parse((await calibrate(hr, id, null)).body).calibratedRating,
      ).toBeNull();
      for (const rating of [0, 6, 2.5]) expect((await calibrate(hr, id, rating)).status).toBe(400);
      const progress = reviewCycleSchema.parse(
        (await hr.agent.get(`${api}/reviews/cycles/${cycle.id}`)).body,
      ).progress;
      expect(progress).toMatchObject({ calibrated: 0 });
    });

    it('keeps the calibrated rating from the manager and the employee until release', async () => {
      const cycle = await openCycle();
      const id = await submitBoth(cycle, dan, mia, 3);
      await moved(cycle.id, 'calibrate');
      await calibrate(hr, id, 5);
      expect((await detail(hr, id)).calibratedRating).toBe(5);
      for (const who of [mia, dan]) {
        const d = await detail(who, id);
        expect(d.calibratedRating, who.email).toBeNull();
        expect(d.finalRating, who.email).toBeNull();
        expect(JSON.stringify(d), who.email).not.toMatch(/"calibratedRating":5/);
      }
      expect((await detail(hr, id)).finalRating).toBe(5);
    });

    it('needs a submitted manager review, and is never done on your own review', async () => {
      const cycle = await openCycle();
      const id = await myReview(dan, cycle.id);
      await moved(cycle.id, 'calibrate');
      const res = await calibrate(hr, id, 3);
      expect([res.status, errorBody(res).params?.field]).toEqual([409, 'submitted']);
      const own = await myReview(hr, cycle.id);
      expect((await calibrate(hr, own, 3)).status).toBe(403);
      expect((await reopen(hr, own, 'self')).status).toBe(403);
    });

    it('counts calibrated reviews in the progress of the cycle', async () => {
      const cycle = await openCycle();
      const id = await submitBoth(cycle, eve, mia, 3);
      await moved(cycle.id, 'calibrate');
      await calibrate(hr, id, 4);
      const progress = reviewCycleSchema.parse(
        (await hr.agent.get(`${api}/reviews/cycles/${cycle.id}`)).body,
      ).progress!;
      expect(progress).toMatchObject({
        selfSubmitted: 1,
        managerSubmitted: 1,
        calibrated: 1,
        released: 0,
      });
    });

    it('lets HR reopen a submitted part, which also drops the calibrated rating of a manager review', async () => {
      const cycle = await openCycle();
      const id = await submitBoth(cycle, dan, mia, 3);
      for (const who of [mia, dan, ron]) {
        expect((await reopen(who, id, 'manager')).status, who.email).toBe(403);
      }
      const selfOpen = reviewDetailSchema.parse((await reopen(hr, id, 'self')).body);
      expect(selfOpen.selfSubmitted).toBe(false);
      expect((await reopen(hr, id, 'self')).status).toBe(409); // not submitted any more
      expect((await saveSelf(dan, id, { ratings: ratingsFor(cycle, 5) })).status).toBe(200);
      await submitSelf(dan, id);
      await moved(cycle.id, 'calibrate');
      await calibrate(hr, id, 5);
      const managerOpen = reviewDetailSchema.parse((await reopen(admin, id, 'manager')).body);
      expect(managerOpen).toMatchObject({ calibratedRating: null, managerSubmitted: false });
      const bad = await hr.agent.post(`${api}/reviews/${id}/reopen`).send({ part: 'both' });
      expect(bad.status).toBe(400);
    });

    it('cannot reopen once the cycle is closed', async () => {
      const cycle = await openCycle();
      const id = await submitBoth(cycle, dan, mia);
      await moved(cycle.id, 'calibrate');
      await moved(cycle.id, 'close');
      const res = await reopen(hr, id, 'manager');
      expect([res.status, errorBody(res).params?.field]).toEqual([409, 'status']);
      expect((await calibrate(hr, id, 1)).status).toBe(409);
    });
  });

  describe('releasing the results', () => {
    it('releases the reviews with a submitted manager part, and tells their employees', async () => {
      const cycle = await openCycle();
      const danId = await submitBoth(cycle, dan, mia, 3);
      const eveId = await myReview(eve, cycle.id); // the manager never finished this one
      await saveManager(mia, eveId, { ratings: ratingsFor(cycle, 2), overallRating: 2 });
      await moved(cycle.id, 'calibrate');
      await calibrate(hr, danId, 5);
      const closed = await moved(cycle.id, 'close');
      expect(closed.progress).toMatchObject({ managerSubmitted: 1, released: 1 });

      const released = await detail(dan, danId);
      expect(released).toMatchObject({ released: true, finalRating: 5, managerSubmitted: true });
      expect(released.manager).toMatchObject({
        summary: 'Their year',
        overallRating: 3,
        author: { id: mia.employeeId },
      });
      expect(released.calibratedRating).toBeNull(); // the employee sees the final rating, not the calibration
      const note = (await notesOf(dan)).find(
        (n) => n.type === 'review.released' && n.params.reviewId === danId,
      );
      expect(note?.params).toEqual({ reviewId: danId });

      const unreleased = await detail(eve, eveId);
      expect(unreleased).toMatchObject({
        released: false,
        manager: null,
        finalRating: null,
        managerSubmitted: null,
      });
      expect((await notesOf(eve)).filter((n) => n.type === 'review.released')).toEqual([]);
      expect(JSON.stringify(unreleased)).not.toContain('Strong');
    });

    it('uses the manager’s overall rating when nothing was calibrated', async () => {
      const cycle = await openCycle();
      const id = await submitBoth(cycle, dan, mia, 4);
      await moved(cycle.id, 'calibrate');
      await moved(cycle.id, 'close');
      expect((await detail(dan, id)).finalRating).toBe(4);
      expect((await detail(mia, id)).finalRating).toBe(4);
    });

    it('lets everybody with a view read a released review as before, and nobody write', async () => {
      const cycle = await openCycle();
      const id = await submitBoth(cycle, dan, mia);
      await moved(cycle.id, 'calibrate');
      await moved(cycle.id, 'close');
      expect(reviewDetailSchema.parse(await detail(mia, id)).cycle.status).toBe('closed');
      for (const res of [
        await saveSelf(dan, id, { ratings: [] }),
        await saveManager(mia, id, { ratings: [] }),
      ]) {
        expect([res.status, errorBody(res).params?.field]).toEqual([409, 'status']);
      }
      const d = await detail(dan, id);
      expect([d.canWriteSelf, d.canWriteManager, d.canCalibrate, d.canReopen]).toEqual([
        false,
        false,
        false,
        false,
      ]);
    });
  });
});
