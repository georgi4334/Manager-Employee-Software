import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SystemPrismaService } from '../src/infrastructure/prisma/system-prisma.service.js';
import { TenantContext } from '../src/infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../src/infrastructure/tenancy/tenant-db.service.js';
import { deleteEndedSignIns } from '../src/modules/auth/sign-in-cleanup.js';
import { RemindersService } from '../src/modules/notifications/delivery/reminders.service.js';
import { testDbUrls } from './db-urls.js';
import { createTestApp, testEnv } from './helpers.js';
import { PASSWORD, httpWorkspaceHelpers } from './support/http-workspace.js';

const urls = testDbUrls();
const DAY = 24 * 60 * 60 * 1000;

describe.skipIf(!urls)('clean-up of ended sign-ins (real database)', () => {
  const env = testEnv({
    DATABASE_URL: urls?.app,
    SYSTEM_DATABASE_URL: urls?.system,
    TRUST_PROXY: 'true',
  });
  let app: NestExpressApplication;
  let system: SystemPrismaService;
  const { workspace } = httpWorkspaceHelpers(() => app);
  let hashes = 0;
  const ago = (days: number) => new Date(Date.now() - days * DAY);
  const ahead = (days: number) => ago(-days);
  const sweep = (now?: Date) => app.get(RemindersService).run(now);

  beforeAll(async () => {
    app = await createTestApp({ env });
    system = app.get(SystemPrismaService);
  });
  afterAll(async () => {
    await system.tenant.deleteMany();
    await app.close();
  });
  beforeEach(async () => {
    await system.tenant.deleteMany();
  });

  async function person(slug: string) {
    const tenant = await system.tenant.create({ data: { name: slug, slug } });
    const user = await system.user.create({
      data: { tenantId: tenant.id, email: `ann@${slug}.eu`, status: 'active' },
    });
    return { tenantId: tenant.id, userId: user.id };
  }
  type Person = Awaited<ReturnType<typeof person>>;

  /** A sign-in with one used and one unused refresh token. */
  const session = (who: Person, data: { expiresAt: Date; revokedAt?: Date }) =>
    system.session.create({
      data: {
        ...who,
        method: 'password',
        ...data,
        refreshTokens: {
          create: [ago(20), null].map((usedAt) => ({
            tokenHash: `cleanup-${++hashes}`,
            expiresAt: ago(6),
            usedAt,
          })),
        },
      },
    });
  const link = (who: Person, data: { expiresAt: Date; usedAt?: Date }) =>
    system.authToken.create({
      data: { ...who, purpose: 'invite', tokenHash: `cleanup-${++hashes}`, ...data },
    });
  const sessionsLeft = async () =>
    (await system.session.findMany({ select: { id: true } })).map((row) => row.id).sort();
  const linksLeft = async () =>
    (await system.authToken.findMany({ select: { id: true } })).map((row) => row.id).sort();

  it('deletes sign-ins that expired or were ended more than 7 days ago, with their refresh tokens', async () => {
    const ann = await person('acme');
    await session(ann, { expiresAt: ago(8) });
    await session(ann, { expiresAt: ahead(20), revokedAt: ago(8) });
    const kept = [
      await session(ann, { expiresAt: ago(6) }),
      await session(ann, { expiresAt: ahead(20), revokedAt: ago(6) }),
      await session(ann, { expiresAt: ahead(20) }),
    ].map((row) => row.id);

    expect((await sweep()).signIns).toBe(2);
    expect(await sessionsLeft()).toEqual(kept.sort());
    const tokens = await system.refreshToken.findMany({ select: { sessionId: true } });
    // A live sign-in keeps its used tokens too: one that comes back is how a theft is noticed.
    expect(tokens.map((row) => row.sessionId).sort()).toEqual([...kept, ...kept].sort());
    expect((await sweep()).signIns).toBe(0);
  });

  it('deletes one-time links used or expired more than 7 days ago and keeps the usable ones', async () => {
    const ann = await person('acme');
    await link(ann, { expiresAt: ago(8) });
    await link(ann, { expiresAt: ahead(1), usedAt: ago(8) });
    const kept = [
      await link(ann, { expiresAt: ahead(5) }),
      await link(ann, { expiresAt: ago(6) }),
      await link(ann, { expiresAt: ahead(1), usedAt: ago(6) }),
    ].map((row) => row.id);

    expect((await sweep()).signIns).toBe(2);
    expect(await linksLeft()).toEqual(kept.sort());
  });

  it('works in every workspace, and one run inside a workspace cannot reach another', async () => {
    const ann = await person('acme');
    const bob = await person('globex');
    for (const who of [ann, bob]) {
      await session(who, { expiresAt: ago(8) });
      await link(who, { expiresAt: ago(8) });
    }
    const inAcme = await app
      .get(TenantContext)
      .run(ann.tenantId, () => app.get(TenantDb).tx((tx) => deleteEndedSignIns(tx, new Date())));
    expect(inAcme).toBe(2);
    expect(await system.session.findMany({ select: { tenantId: true } })).toEqual([
      { tenantId: bob.tenantId },
    ]);
    expect(await system.authToken.findMany({ select: { tenantId: true } })).toEqual([
      { tenantId: bob.tenantId },
    ]);

    expect((await sweep()).signIns).toBe(2);
    expect(await system.session.count()).toBe(0);
    expect(await system.authToken.count()).toBe(0);
  });

  it('never signs anybody out, and an ended sign-in stays refused before and after', async () => {
    const acme = await workspace('acme');
    const { agent } = acme.admin;
    const refresh = () => agent.post('/api/v1/auth/refresh');
    await sweep();
    expect((await agent.get('/api/v1/auth/me')).status).toBe(200);
    expect((await refresh()).status).toBe(204);

    await system.session.updateMany({ data: { revokedAt: ago(8) } });
    expect((await agent.get('/api/v1/auth/me')).status).toBe(401);
    await sweep();
    expect(await system.session.count()).toBe(0);
    expect((await agent.get('/api/v1/auth/me')).status).toBe(401);
    expect((await refresh()).status).toBe(401);
    // Signing in again starts a new one.
    const again = await agent
      .post('/api/v1/auth/login')
      .send({ email: acme.admin.email, password: PASSWORD });
    expect(again.status).toBe(200);
  });
});
