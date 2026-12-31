import type { NestExpressApplication } from '@nestjs/platform-express';
import { addDays, attendanceRecordListSchema, employeeSchema, todayIn } from '@intime/contracts';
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

export const ZONE = 'Europe/Sofia';

/**
 * The two workspaces of the attendance tests. `setUpAttendance()` at the top of the describe block starts the app
 * and fills these in before the first test of the file (every file has its own app and its own rows). Until then
 * they are undefined: use them inside tests and hooks only.
 */
export let app: NestExpressApplication;
export let system: SystemPrismaService;
export let acme: Workspace;
export let globex: Workspace;
export let hr: Person;
export let mia: Person; // manager
export let dan: Person; // reports to mia
export let eve: Person; // reports to dan
export let gus: Person; // nobody's report

const { workspace, onboard, accept } = httpWorkspaceHelpers(() => app);
export { accept, onboard };

export const today = todayIn(ZONE);
export const ago = (days: number) => addDays(today, -days);
export const asTenant = <T>(tenantId: string, fn: (tx: TenantTx) => Promise<T>) =>
  app.get(TenantContext).run(tenantId, () => app.get(TenantDb).tx(fn));

export const manage = (ws: Workspace, employeeId: string, managerId: string | null) =>
  ws.admin.agent
    .put(`/api/v1/org/employees/${employeeId}/assignment`)
    .send({ managerId, departmentId: null });

export const checkIn = (who: Member, body: object = { mode: 'office' }) =>
  who.agent.post('/api/v1/attendance/check-in').send(body);
export const checkOut = (who: Member, body: object = {}) =>
  who.agent.post('/api/v1/attendance/check-out').send(body);
export const entry = (who: Member, body: object) =>
  who.agent.post('/api/v1/attendance/records').send(body);
export const day = (date: string, startTime = '09:00', endTime = '17:30', extra: object = {}) => ({
  date,
  startTime,
  endTime,
  mode: 'office',
  ...extra,
});
export const list = async (who: Member, query: object) => {
  const res = await who.agent.get('/api/v1/attendance/records').query(query);
  expect(res.status).toBe(200);
  return attendanceRecordListSchema.parse(res.body);
};
export const notesOf = async (who: Member) => {
  await app.get(OutboxWorker).runOnce();
  const res = await who.agent.get('/api/v1/notifications');
  return res.body.items as { type: string; params: Record<string, unknown> }[];
};
export const insertRecord = (
  employeeId: string,
  checkInAt: Date,
  checkOutAt: Date | null,
  extra: object = {},
) =>
  system.attendanceRecord.create({
    data: {
      tenantId: acme.tenantId,
      employeeId,
      workDate: new Date(`${todayIn(ZONE, checkInAt)}T00:00:00Z`),
      checkInAt,
      checkOutAt,
      mode: 'office',
      ...extra,
    },
  });
export const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);

export function setUpAttendance() {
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
    const adminEmployee = employeeSchema.parse(
      (await acme.admin.agent.get('/api/v1/employees/me')).body,
    ).id;
    for (const [who, manager] of [
      [mia, adminEmployee],
      [hr, adminEmployee],
      [dan, mia.employeeId],
      [eve, dan.employeeId],
    ] as const) {
      expect((await manage(acme, who.employeeId, manager)).status).toBe(204);
    }
  });
  afterAll(async () => {
    await system.tenant.deleteMany();
    await app.close();
  });
}
