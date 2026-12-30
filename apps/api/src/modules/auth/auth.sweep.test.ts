import { describe, expect, it, vi } from 'vitest';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { SweepRegistry, type SweepWorkspace } from '../notifications/sweep.js';
import { AuthSweep } from './auth.sweep.js';

const NOW = new Date('2026-12-30T10:00:00Z');
const WEEK_AGO = new Date('2026-12-23T10:00:00Z');

function setUp(sessions: string[], links: string[]) {
  const table = (ids: string[]) => ({
    findMany: vi.fn(async () => ids.map((id) => ({ id }))),
    deleteMany: vi.fn(async (args: { where: { id: { in: string[] } } }) => ({
      count: args.where.id.in.length,
    })),
  });
  const tx = { session: table(sessions), authToken: table(links) };
  const queue = vi.fn(async () => undefined);
  const workspace: SweepWorkspace = { tenantId: 't1', now: NOW, zone: async () => 'UTC', queue };
  const registry = new SweepRegistry();
  new AuthSweep(registry).onModuleInit();
  const [step] = registry.list();
  const run = () => step!.run(tx as unknown as TenantTx, workspace);
  return { tx, queue, registry, run };
}

describe('AuthSweep', () => {
  it('registers one workspace step and no job', () => {
    const { registry } = setUp([], []);
    expect(registry.list().map((step) => step.name)).toEqual(['signIns']);
    expect(registry.listJobs()).toEqual([]);
  });

  it('deletes sign-ins and links that ended more than a week ago, in batches, and tells nobody', async () => {
    const { tx, queue, run } = setUp(['s1', 's2'], ['l1']);
    expect(await run()).toBe(3);
    expect(tx.session.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: [{ expiresAt: { lt: WEEK_AGO } }, { revokedAt: { lt: WEEK_AGO } }] },
        take: 500,
      }),
    );
    expect(tx.authToken.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: [{ expiresAt: { lt: WEEK_AGO } }, { usedAt: { lt: WEEK_AGO } }] },
        take: 500,
      }),
    );
    expect(tx.session.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['s1', 's2'] } } });
    expect(tx.authToken.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['l1'] } } });
    expect(queue).not.toHaveBeenCalled();
  });

  it('writes nothing when nothing has ended', async () => {
    const { tx, run } = setUp([], []);
    expect(await run()).toBe(0);
    expect(tx.session.deleteMany).not.toHaveBeenCalled();
    expect(tx.authToken.deleteMany).not.toHaveBeenCalled();
  });
});
