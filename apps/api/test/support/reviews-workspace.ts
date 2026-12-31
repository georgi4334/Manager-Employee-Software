import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  addDays,
  reviewCycleSchema,
  reviewDetailSchema,
  reviewListSchema,
  todayIn,
  type ReviewCycle,
} from '@intime/contracts';
import { afterAll, beforeAll, expect } from 'vitest';
import { SystemPrismaService } from '../../src/infrastructure/prisma/system-prisma.service.js';
import { OutboxWorker } from '../../src/modules/notifications/delivery/outbox-worker.service.js';
import { testDbUrls } from '../db-urls.js';
import { createTestApp, testEnv } from '../helpers.js';
import {
  httpWorkspaceHelpers,
  type Member,
  type Person,
  type Workspace,
} from './http-workspace.js';

const ZONE = 'Europe/Sofia';
export const api = '/api/v1';

/**
 * The two workspaces of the performance review tests. `setUpReviews()` at the top of the describe block starts the
 * app and fills these in before the first test of the file (every file has its own app and its own rows). Until
 * then they are undefined: use them inside tests and hooks only.
 */
let app: NestExpressApplication;
export let system: SystemPrismaService;
export let acme: Workspace;
export let globex: Workspace;
export let hr: Person; // calibrator, manages cycles
export let mia: Person; // manager of dan and eve
export let ron: Person; // manager without reports
export let dan: Person;
export let eve: Person;
export let gus: Person; // no manager
export let admin: Person;
export const today = todayIn(ZONE);

const { workspace, onboard } = httpWorkspaceHelpers(() => app);
export { onboard };

export const assign = async (who: Person, managerId: string | null) => {
  const res = await acme.admin.agent
    .put(`${api}/org/employees/${who.employeeId}/assignment`)
    .send({ managerId, departmentId: null });
  expect(res.status).toBe(204);
};
export const dates = {
  periodStart: '2026-01-01',
  periodEnd: '2026-06-30',
  selfDue: addDays(today, 14),
  managerDue: addDays(today, 28),
};
export const newCycle = async (body: object = {}, competencies = ['Teamwork', 'Delivery']) => {
  const res = await hr.agent
    .post(`${api}/reviews/cycles`)
    .send({ name: 'H1 2026', ...dates, ...body });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  let cycle = reviewCycleSchema.parse(res.body);
  for (const name of competencies) {
    const add = await hr.agent
      .post(`${api}/reviews/cycles/${cycle.id}/competencies`)
      .send({ name });
    expect(add.status, JSON.stringify(add.body)).toBe(201);
    cycle = reviewCycleSchema.parse(add.body);
  }
  return cycle;
};
export const move = (who: Member, cycleId: string, step: 'open' | 'calibrate' | 'close') =>
  who.agent.post(`${api}/reviews/cycles/${cycleId}/${step}`);
export const moved = async (cycleId: string, step: 'open' | 'calibrate' | 'close') => {
  const res = await move(hr, cycleId, step);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return reviewCycleSchema.parse(res.body);
};
export const openCycle = async (body: object = {}) => {
  const cycle = await newCycle(body);
  return moved(cycle.id, 'open');
};
export const reviewsOf = async (who: Member, query: object = {}) => {
  const res = await who.agent.get(`${api}/reviews`).query({ pageSize: 100, ...query });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return reviewListSchema.parse(res.body);
};
export const myReview = async (who: Person, cycleId: string) => {
  const found = (await reviewsOf(who, { cycleId, box: 'mine' })).items[0];
  expect(found, `${who.email} in ${cycleId}`).toBeTruthy();
  return found!.id;
};
export const detail = async (who: Member, id: string) => {
  const res = await who.agent.get(`${api}/reviews/${id}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return reviewDetailSchema.parse(res.body);
};
export const ratingsFor = (cycle: ReviewCycle, score = 4, comment?: string) =>
  cycle.competencies.map((c) => ({ competencyId: c.id, score, ...(comment ? { comment } : {}) }));
export const saveSelf = (who: Member, id: string, body: object) =>
  who.agent.put(`${api}/reviews/${id}/self`).send(body);
export const submitSelf = (who: Member, id: string) =>
  who.agent.post(`${api}/reviews/${id}/self/submit`);
export const saveManager = (who: Member, id: string, body: object) =>
  who.agent.put(`${api}/reviews/${id}/manager`).send(body);
export const submitManager = (who: Member, id: string) =>
  who.agent.post(`${api}/reviews/${id}/manager/submit`);
export const calibrate = (who: Member, id: string, rating: number | null) =>
  who.agent.put(`${api}/reviews/${id}/calibration`).send({ rating });
export const reopen = (who: Member, id: string, part: string) =>
  who.agent.post(`${api}/reviews/${id}/reopen`).send({ part });
export const notesOf = async (who: Member) => {
  // Opening a cycle queues an event for everybody: take as many passes as the queue needs.
  for (let pass = 0; pass < 30; pass += 1) {
    await app.get(OutboxWorker).runOnce();
    if (
      (await system.outboxEvent.count({
        where: { status: { in: ['pending', 'processing'] } },
      })) === 0
    )
      break;
  }
  return (await who.agent.get(`${api}/notifications`).query({ limit: 50 })).body.items as {
    type: string;
    params: Record<string, unknown>;
  }[];
};
/** A full run: dan writes and submits, mia writes and submits, up to the point where the cycle is open. */
export const submitBoth = async (cycle: ReviewCycle, person: Person, boss: Person, overall = 4) => {
  const id = await myReview(person, cycle.id);
  expect(
    (await saveSelf(person, id, { ratings: ratingsFor(cycle, 3), summary: 'My year' })).status,
  ).toBe(200);
  expect((await submitSelf(person, id)).status).toBe(200);
  expect(
    (
      await saveManager(boss, id, {
        ratings: ratingsFor(cycle, 4),
        summary: 'Their year',
        overallRating: overall,
      })
    ).status,
  ).toBe(200);
  expect((await submitManager(boss, id)).status).toBe(200);
  return id;
};

export function setUpReviews() {
  const urls = testDbUrls();
  const env = testEnv({
    DATABASE_URL: urls?.app,
    SYSTEM_DATABASE_URL: urls?.system,
    TRUST_PROXY: 'true',
  });

  beforeAll(async () => {
    app = await createTestApp({ env });
    system = app.get(SystemPrismaService);
    acme = await workspace('acme');
    globex = await workspace('globex');
    await system.tenant.update({ where: { id: acme.tenantId }, data: { defaultTimezone: ZONE } });
    hr = await onboard(acme, 'hrx', 'hr');
    mia = await onboard(acme, 'mia', 'manager');
    ron = await onboard(acme, 'ron', 'manager');
    dan = await onboard(acme, 'dan');
    eve = await onboard(acme, 'eve');
    gus = await onboard(acme, 'gus');
    const adminEmployee = await system.employee.findFirstOrThrow({
      where: { tenantId: acme.tenantId, userId: acme.admin.id },
    });
    admin = { ...acme.admin, employeeId: adminEmployee.id };
    await assign(dan, mia.employeeId);
    await assign(eve, mia.employeeId);
  });
  afterAll(async () => {
    await system.tenant.deleteMany();
    await app.close();
  });
}
