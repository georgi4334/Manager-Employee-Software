import type { NestExpressApplication } from '@nestjs/platform-express';
import { addDays, employeeSchema, leaveBalancesSchema, todayIn, weekday } from '@intime/contracts';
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

/**
 * The two workspaces of the leave tests, with plenty of annual leave for everybody. `setUpLeave()` at the top of
 * the describe block starts the app and fills these in before the first test of the file (every file has its own
 * app and its own rows). Until then they are undefined: use them inside tests and hooks only.
 */
export let app: NestExpressApplication;
export let system: SystemPrismaService;
export let acme: Workspace;
export let globex: Workspace;
export let hr: Person;
export let mia: Person; // manager
export let dan: Person; // employee, reports to mia
export let eve: Person; // employee, reports to dan
export let gus: Person; // employee, no manager
export let adminEmployeeId: string;
export let annual: string;
export let sick: string;
export let unpaid: string;

const { workspace, onboard, accept } = httpWorkspaceHelpers(() => app);
export { accept, onboard };

export const today = todayIn('Europe/Sofia');
const thisYear = Number(today.slice(0, 4));
/** Almost all tests request leave in this year (always in the future, always inside the 2-year horizon). */
export const testYear = thisYear + 1;
const firstMonday = (() => {
  let d = `${testYear}-01-10`;
  while (weekday(d) !== 1) d = addDays(d, 1);
  return d;
})();
/** The Monday `n` weeks after the first Monday of the test year (n < 46 stays inside the year). */
export const monday = (n: number): string => addDays(firstMonday, 7 * n);
export const week = (n: number) => ({ startDate: monday(n), endDate: addDays(monday(n), 4) });
/** Every person walks through their own weeks, so their requests never collide with each other. */
const nextWeekOf = new Map<string, number>();
export const freshWeek = (who?: { id: string }) => {
  const key = who?.id ?? 'shared';
  const n = nextWeekOf.get(key) ?? 0;
  nextWeekOf.set(key, n + 1);
  return week(n);
};
/** Reserve `count` consecutive weeks for a person. */
export const reserve = (who: { id: string }, count: number) => {
  const key = who.id;
  const n = nextWeekOf.get(key) ?? 0;
  nextWeekOf.set(key, n + count);
  return n;
};

export const asTenant = <T>(tenantId: string, fn: (tx: TenantTx) => Promise<T>) =>
  app.get(TenantContext).run(tenantId, () => app.get(TenantDb).tx(fn));

export const manage = (ws: Workspace, employeeId: string, managerId: string | null) =>
  ws.admin.agent
    .put(`/api/v1/org/employees/${employeeId}/assignment`)
    .send({ managerId, departmentId: null });

export const body = (
  typeId: string,
  w: { startDate: string; endDate: string },
  extra: object = {},
) => ({
  leaveTypeId: typeId,
  ...w,
  ...extra,
});
export const request = (
  who: Member,
  typeId: string,
  w: { startDate: string; endDate: string },
  extra: object = {},
) => who.agent.post('/api/v1/leave/requests').send(body(typeId, w, extra));
export const decide = (
  who: Member,
  id: string,
  what: 'approve' | 'reject' | 'cancel',
  comment?: string,
) => who.agent.post(`/api/v1/leave/requests/${id}/${what}`).send(comment ? { comment } : {});
export const balance = (who: Member, employeeId?: string, year?: number) =>
  who.agent
    .get('/api/v1/leave/balances')
    .query({ ...(employeeId ? { employeeId } : {}), ...(year ? { year } : {}) });
export const annualFigures = async (who: Member, employeeId?: string, year = testYear) => {
  const res = await balance(who, employeeId, year);
  expect(res.status).toBe(200);
  return leaveBalancesSchema.parse(res.body).balances.find((b) => b.leaveTypeId === annual)!;
};
export const notificationsOf = async (who: Member) => {
  await app.get(OutboxWorker).runOnce();
  const res = await who.agent.get('/api/v1/notifications');
  expect(res.status).toBe(200);
  return res.body.items as { type: string; params: Record<string, unknown> }[];
};

export function setUpLeave() {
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
    hr = await onboard(acme, 'hrx', 'hr');
    mia = await onboard(acme, 'mia', 'manager');
    dan = await onboard(acme, 'dan');
    eve = await onboard(acme, 'eve');
    gus = await onboard(acme, 'gus');
    adminEmployeeId = employeeSchema.parse(
      (await acme.admin.agent.get('/api/v1/employees/me')).body,
    ).id;
    for (const [who, manager] of [
      [mia, adminEmployeeId],
      [hr, adminEmployeeId],
      [dan, mia.employeeId],
      [eve, dan.employeeId],
    ] as const) {
      expect((await manage(acme, who.employeeId, manager)).status).toBe(204);
    }
    const types = (await dan.agent.get('/api/v1/leave/types')).body as {
      id: string;
      key: string;
    }[];
    annual = types.find((t) => t.key === 'annual')!.id;
    sick = types.find((t) => t.key === 'sick')!.id;
    unpaid = types.find((t) => t.key === 'unpaid')!.id;
    // The shared people file many requests; give them plenty of days so only the balance tests run dry.
    for (const who of [hr, mia, dan, eve, gus]) {
      const res = await hr.agent.post('/api/v1/leave/balances/adjustments').send({
        employeeId: who.employeeId,
        leaveTypeId: annual,
        year: testYear,
        delta: 60,
      });
      expect(res.status).toBe(201);
    }
    const adminAdjust = await hr.agent.post('/api/v1/leave/balances/adjustments').send({
      employeeId: adminEmployeeId,
      leaveTypeId: annual,
      year: testYear,
      delta: 60,
    });
    expect(adminAdjust.status).toBe(201);
  });
  afterAll(async () => {
    await system.tenant.deleteMany();
    await app.close();
  });
}
