import type { NestExpressApplication } from '@nestjs/platform-express';
import { checklistListSchema, checklistTemplateListSchema, todayIn } from '@intime/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SystemPrismaService } from '../src/infrastructure/prisma/system-prisma.service.js';
import { TenantContext } from '../src/infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../src/infrastructure/tenancy/tenant-db.service.js';
import { RemindersService } from '../src/modules/notifications/delivery/reminders.service.js';
import {
  DEMO_CHECKLISTS,
  DEMO_TEMPLATES,
  seedDemoChecklists,
} from '../src/modules/tenants/demo-seed.checklists.js';
import { testDbUrls } from './db-urls.js';
import { createTestApp, testEnv } from './helpers.js';
import { httpWorkspaceHelpers, type Workspace } from './support/http-workspace.js';

const urls = testDbUrls();
const ZONE = 'Europe/Sofia';
const api = '/api/v1';

describe.skipIf(!urls)('demo seed: checklists (real database)', () => {
  const env = testEnv({
    DATABASE_URL: urls?.app,
    SYSTEM_DATABASE_URL: urls?.system,
    TRUST_PROXY: 'true',
  });
  let app: NestExpressApplication;
  let system: SystemPrismaService;
  const { workspace } = httpWorkspaceHelpers(() => app);
  let acme: Workspace;
  let globex: Workspace;
  let people: { id: string; managerId: string | null }[];

  const seed = () =>
    app.get(TenantContext).run(acme.tenantId, () =>
      app.get(TenantDb).tx((tx) =>
        seedDemoChecklists(tx, {
          today: todayIn(ZONE),
          zone: ZONE,
          people,
          admin: people[0]!.id,
        }),
      ),
    );

  beforeAll(async () => {
    app = await createTestApp({ env });
    system = app.get(SystemPrismaService);
    acme = await workspace('acme');
    globex = await workspace('globex');
    await system.tenant.update({
      where: { id: acme.tenantId },
      data: { defaultTimezone: ZONE },
    });
    people = [];
    for (let i = 0; i <= 10; i++) {
      const managerId: string | null = people[0]?.id ?? null;
      const { id } = await system.employee.create({
        data: { tenantId: acme.tenantId, firstName: `P${i}`, lastName: 'Test', managerId },
        select: { id: true },
      });
      people.push({ id, managerId });
    }
  }, 60_000);
  afterAll(async () => {
    // The database is shared by all test files: the next one creates "acme" and "globex" again.
    await system?.tenant.deleteMany();
    await app?.close();
  });

  it('fills templates and checklists that the API lists in every status', async () => {
    expect(await seed()).toEqual({
      templates: DEMO_TEMPLATES.length,
      checklists: DEMO_CHECKLISTS.length,
    });
    const list = checklistListSchema.parse(
      (await acme.admin.agent.get(`${api}/checklists?status=all`)).body,
    );
    expect(list.total).toBe(DEMO_CHECKLISTS.length);
    expect(new Set(list.items.map((c) => c.status))).toEqual(
      new Set(['open', 'done', 'cancelled']),
    );
    expect(list.items.some((c) => c.status === 'open' && c.overdue > 0)).toBe(true);
    const templates = checklistTemplateListSchema.parse(
      (await acme.admin.agent.get(`${api}/checklist-templates`)).body,
    );
    expect(templates.items.map((t) => t.name).sort()).toEqual(
      DEMO_TEMPLATES.map((t) => t.name).sort(),
    );
  });

  it('adds nothing on a second run', async () => {
    expect(await seed()).toEqual({ templates: 0, checklists: 0 });
  });

  it('tells nobody: no audit entry, no event, and the reminder sweep finds nothing to say', async () => {
    await app.get(RemindersService).run();
    const where = { tenantId: acme.tenantId };
    expect(
      await system.outboxEvent.count({ where: { ...where, type: { startsWith: 'checklist.' } } }),
    ).toBe(0);
    expect(
      await system.auditLog.count({ where: { ...where, action: { startsWith: 'checklist' } } }),
    ).toBe(0);
  });

  it('stays in its workspace', async () => {
    const where = { tenantId: globex.tenantId };
    expect(await system.checklist.count({ where })).toBe(0);
    expect(await system.checklistTemplate.count({ where })).toBe(0);
  });

  it('keeps the default template and the open checklist a workspace already has', async () => {
    const where = { tenantId: acme.tenantId };
    await system.checklist.deleteMany({ where });
    await system.checklistTemplate.deleteMany({ where });
    await system.checklistTemplate.create({
      data: { ...where, name: 'Our own', kind: 'onboarding', isDefault: true },
    });
    const taken = people[1 + DEMO_CHECKLISTS[0]!.person]!;
    await system.checklist.create({
      data: {
        ...where,
        employeeId: taken.id,
        kind: 'onboarding',
        name: 'Our own',
        anchorDate: new Date('2026-01-01T00:00:00Z'),
      },
    });
    expect(await seed()).toEqual({
      templates: DEMO_TEMPLATES.length,
      checklists: DEMO_CHECKLISTS.length - 1,
    });
    const defaults = await system.checklistTemplate.findMany({
      where: { ...where, kind: 'onboarding', isDefault: true },
      select: { name: true },
    });
    expect(defaults).toEqual([{ name: 'Our own' }]);
    expect(await system.checklist.count({ where: { ...where, employeeId: taken.id } })).toBe(1);
  });
});
