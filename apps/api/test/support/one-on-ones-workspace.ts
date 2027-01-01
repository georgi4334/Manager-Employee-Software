import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  addDays,
  oneOnOneCalendarSchema,
  oneOnOneDetailSchema,
  oneOnOneListSchema,
  todayIn,
  type OneOnOneDetail,
  type OneOnOneMode,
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

export const ZONE = 'Europe/Sofia';
export const api = '/api/v1';

/**
 * The two workspaces of the 1:1 tests. `setUpOneOnOnes()` at the top of the describe block starts the app and fills
 * these in before the first test of the file (every file has its own app and its own rows). Until then they are
 * undefined: use them inside tests and hooks only.
 */
export let app: NestExpressApplication;
export let system: SystemPrismaService;
export let acme: Workspace;
export let globex: Workspace;
export let hr: Person; // manager of mia
export let mia: Person; // manager of dan and eve
export let ron: Person; // manager role, no manager, no reports
export let dan: Person; // report of mia
export let eve: Person; // report of mia
export let gus: Person; // employee without a manager
export const today = todayIn(ZONE);
export const soon = addDays(today, 3);

const { workspace, onboard } = httpWorkspaceHelpers(() => app);
export { onboard, workspace };

export const assign = async (
  who: { employeeId: string },
  managerId: string | null,
  ws: Workspace = acme,
) => {
  const res = await ws.admin.agent
    .put(`${api}/org/employees/${who.employeeId}/assignment`)
    .send({ managerId, departmentId: null });
  expect(res.status).toBe(204);
};
/** A new employee of acme who reports to `manager`, for tests that need meetings nobody else touches. */
export const report = async (name: string, manager: Person = mia): Promise<Person> => {
  const who = await onboard(acme, name);
  await assign(who, manager.employeeId);
  return who;
};
export const deactivate = async (who: Person) => {
  const res = await hr.agent
    .post(`${api}/employees/${who.employeeId}/deactivate`)
    .send({ terminationDate: today });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
};

export const create = (who: Member, body: object = {}) =>
  who.agent.post(`${api}/one-on-ones`).send({ date: soon, time: '10:00', ...body });
export const made = async (who: Member, body: object = {}): Promise<OneOnOneDetail> => {
  const res = await create(who, body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return oneOnOneDetailSchema.parse(res.body);
};
export const open = (who: Member, id: string) => who.agent.get(`${api}/one-on-ones/${id}`);
export const read = async (who: Member, id: string): Promise<OneOnOneDetail> => {
  const res = await open(who, id);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return oneOnOneDetailSchema.parse(res.body);
};
export const patch = (who: Member, id: string, body: object, mode?: OneOnOneMode) =>
  who.agent
    .patch(`${api}/one-on-ones/${id}`)
    .query(mode ? { mode } : {})
    .send(body);
export const listOf = async (who: Member, query: object = {}) => {
  const res = await who.agent.get(`${api}/one-on-ones`).query({ status: 'all', ...query });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return oneOnOneListSchema.parse(res.body);
};
export const ids = async (who: Member, query: object = {}) =>
  (await listOf(who, { pageSize: 100, ...query })).items.map((m) => m.id);
export const calendarOf = async (who: Member, from = today, to = addDays(from, 92)) => {
  const res = await who.agent.get(`${api}/one-on-ones/calendar`).query({ from, to });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return oneOnOneCalendarSchema.parse(res.body).items;
};
export const item = (who: Member, id: string, body: object = {}) =>
  who.agent.post(`${api}/one-on-ones/${id}/action-items`).send({ title: 'Send notes', ...body });
/** The id of the last action item in a meeting response. */
export const lastItem = (body: unknown): string =>
  oneOnOneDetailSchema.parse(body).actionItems.at(-1)!.id;

export const notesOf = async (who: Member) => {
  await app.get(OutboxWorker).runOnce();
  return (await who.agent.get(`${api}/notifications`)).body.items as {
    type: string;
    params: Record<string, unknown>;
  }[];
};
export const changes = async (who: Member, meetingId: string) =>
  (await notesOf(who))
    .filter((n) => n.type === 'one_on_one.changed' && n.params.meetingId === meetingId)
    .map((n) => n.params);

export function setUpOneOnOnes() {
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
    await assign(mia, hr.employeeId);
    await assign(dan, mia.employeeId);
    await assign(eve, mia.employeeId);
  });
  afterAll(async () => {
    await system.tenant.deleteMany();
    await app.close();
  });
}
