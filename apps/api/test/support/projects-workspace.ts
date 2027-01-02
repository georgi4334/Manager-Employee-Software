import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  addDays,
  assignmentSchema,
  projectDetailSchema,
  projectListSchema,
  todayIn,
} from '@intime/contracts';
import { afterAll, beforeAll, expect } from 'vitest';
import { SystemPrismaService } from '../../src/infrastructure/prisma/system-prisma.service.js';
import { TenantContext, type TenantTx } from '../../src/infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../../src/infrastructure/tenancy/tenant-db.service.js';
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

/**
 * The two workspaces of the client and project tests. `setUpProjects()` at the top of the describe block starts the
 * app and fills these in before the first test of the file (every file has its own app and its own rows). Until
 * then they are undefined: use them inside tests and hooks only.
 */
let app: NestExpressApplication;
export let system: SystemPrismaService;
export let acme: Workspace;
export let globex: Workspace;
export let hr: Person;
export let mia: Person; // manager of dan
export let ron: Person; // another manager, nobody's boss
export let dan: Person; // reports to mia
export let eve: Person; // unrelated employee
export let gus: Person; // another unrelated employee

const { workspace, member, onboard } = httpWorkspaceHelpers(() => app);
export { member, onboard };

export const today = todayIn(ZONE);
export const asTenant = <T>(tenantId: string, fn: (tx: TenantTx) => Promise<T>) =>
  app.get(TenantContext).run(tenantId, () => app.get(TenantDb).tx(fn));
export let counter = 0;
const code = () => `P${String(++counter).padStart(3, '0')}`;

export const api = '/api/v1';
export const createClient = (who: Member, body: object) =>
  who.agent.post(`${api}/clients`).send(body);
export const createProject = (who: Member, body: object = {}) =>
  who.agent
    .post(`${api}/projects`)
    .send({ code: code(), name: 'Website', startDate: today, ...body });
export const made = async (who: Member, body: object = {}) => {
  const res = await createProject(who, body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return projectDetailSchema.parse(res.body);
};
export const staff = (who: Member, projectId: string, body: object) =>
  who.agent.post(`${api}/projects/${projectId}/assignments`).send(body);
export const staffed = async (who: Member, projectId: string, body: object) => {
  const res = await staff(who, projectId, body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return assignmentSchema.parse(res.body);
};
export const open = (who: Member, id: string) => who.agent.get(`${api}/projects/${id}`);
export const listIds = async (who: Member, query: object = {}) => {
  const res = await who.agent.get(`${api}/projects`).query({ pageSize: 100, ...query });
  expect(res.status).toBe(200);
  return projectListSchema.parse(res.body).items.map((p) => p.id);
};
export const notesOf = async (who: Member) => {
  await app.get(OutboxWorker).runOnce();
  return (await who.agent.get(`${api}/notifications`)).body.items as {
    type: string;
    params: Record<string, unknown>;
  }[];
};
export const range = (from: number, to: number | null) => ({
  fromDate: addDays(today, from),
  ...(to === null ? {} : { toDate: addDays(today, to) }),
});

export function setUpProjects() {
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
    const manage = await acme.admin.agent
      .put(`${api}/org/employees/${dan.employeeId}/assignment`)
      .send({ managerId: mia.employeeId, departmentId: null });
    expect(manage.status).toBe(204);
  });
  afterAll(async () => {
    await system.tenant.deleteMany();
    await app.close();
  });
}
