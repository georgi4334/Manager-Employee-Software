import { describe, expect, it, vi } from 'vitest';
import type { SystemPrismaService } from '../../../infrastructure/prisma/system-prisma.service.js';
import type { TenantContext } from '../../../infrastructure/tenancy/tenant-context.js';
import type { TenantDb } from '../../../infrastructure/tenancy/tenant-db.service.js';
import { SweepRegistry, type SweepJob, type SweepStep } from '../sweep.js';
import { RemindersService } from './reminders.service.js';

const USER = '0192f5a0-0000-7000-8000-00000000000a';
const NOW = new Date('2026-10-26T20:00:00Z');
const notice = { recipientUserId: USER, date: '2026-10-26', time: '18:00' };

/** The given steps over two workspaces; the transaction holds only what the sweep itself touches. */
function build(steps: SweepStep[], workspaces = ['t1', 't2'], jobs: SweepJob[] = []) {
  const tx = {
    outboxEvent: { createMany: vi.fn(async () => ({ count: 1 })) },
    tenant: { findUnique: vi.fn(async () => ({ defaultTimezone: 'UTC' })) },
  };
  const system = {
    tenant: { findMany: vi.fn(async () => workspaces.map((id) => ({ id }))) },
  };
  const context = { run: vi.fn(<T>(_id: string, fn: () => T) => fn()) };
  const db = { tx: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)) };
  const sweep = new SweepRegistry();
  for (const step of steps) sweep.register(step);
  for (const job of jobs) sweep.registerJob(job);
  const service = new RemindersService(
    system as unknown as SystemPrismaService,
    context as unknown as TenantContext,
    db as unknown as TenantDb,
    sweep,
  );
  return { service, tx, context, db };
}

const step = (name: string, run: SweepStep['run']) => ({ name, run: vi.fn(run) });

describe('RemindersService (the sweep)', () => {
  it('runs every step in every workspace, inside it, and adds up the counts under their names', async () => {
    const settle = step('autoCheckouts', async () => 2);
    const remind = step('attendance', async () => 1);
    const { service, tx, context } = build([settle, remind]);
    expect(await service.run(NOW)).toEqual({ autoCheckouts: 4, attendance: 2 });
    expect(context.run.mock.calls.map((c) => c[0])).toEqual(['t1', 't2']);
    expect(settle.run).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ tenantId: 't1', now: NOW }),
    );
    expect(remind.run).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ tenantId: 't2', now: NOW }),
    );
  });

  it('runs the steps of a workspace in the order they were registered', async () => {
    const log: string[] = [];
    const first = step('autoCheckouts', async (_tx, workspace) => {
      log.push(`first ${workspace.tenantId}`);
      return 0;
    });
    const second = step('attendance', async (_tx, workspace) => {
      log.push(`second ${workspace.tenantId}`);
      return 0;
    });
    const { service } = build([first, second]);
    await service.run(NOW);
    expect(log).toEqual(['first t1', 'second t1', 'first t2', 'second t2']);
  });

  it('answers zero for every step when there is no workspace', async () => {
    const { service } = build([step('timers', async () => 1)], []);
    expect(await service.run(NOW)).toEqual({ timers: 0 });
  });

  it('gives a step the workspace time zone, looked up once, and a queue into the same transaction', async () => {
    const zones: string[] = [];
    const settle = step('autoCheckouts', async (_tx, workspace) => {
      zones.push(await workspace.zone(), await workspace.zone());
      await workspace.queue('attendance.auto_checked_out', notice);
      return 1;
    });
    const { service, tx } = build([settle]);
    tx.tenant.findUnique.mockResolvedValue({ defaultTimezone: 'Europe/Sofia' });
    await service.run(NOW);
    expect(zones).toEqual(['Europe/Sofia', 'Europe/Sofia', 'Europe/Sofia', 'Europe/Sofia']);
    expect(tx.tenant.findUnique).toHaveBeenCalledTimes(2);
    expect(tx.outboxEvent.createMany).toHaveBeenCalledTimes(2);
    expect(tx.outboxEvent.createMany).toHaveBeenCalledWith({
      data: [{ type: 'attendance.auto_checked_out', params: notice }],
    });
  });

  it('gives every step a transaction of its own', async () => {
    const { service, db } = build([step('timers', async () => 1), step('events', async () => 1)]);
    await service.run(NOW);
    expect(db.tx).toHaveBeenCalledTimes(4);
  });

  it('refuses an event with wrong params, and with it that step', async () => {
    const careless = step('autoCheckouts', async (_tx, workspace) => {
      await workspace.queue('attendance.auto_checked_out', {
        ...notice,
        recipientUserId: 'nobody',
      });
      return 1;
    });
    const { service, tx } = build([careless]);
    expect(await service.run(NOW)).toEqual({ autoCheckouts: 0 });
    expect(tx.outboxEvent.createMany).not.toHaveBeenCalled();
  });

  it('a failing step costs only its own work in that workspace', async () => {
    const before = step('timers', async () => 1);
    const flaky = step('events', async (_tx, workspace) => {
      if (workspace.tenantId === 't1') throw new Error('db down');
      return 1;
    });
    const after = step('checklists', async () => 1);
    const { service } = build([before, flaky, after]);
    expect(await service.run(NOW)).toEqual({ timers: 2, events: 1, checklists: 2 });
  });

  it('runs each job once, after the steps of every workspace, and counts it under its name', async () => {
    const order: string[] = [];
    const timers = step('timers', async (_tx, workspace) => {
      order.push(`timers:${workspace.tenantId}`);
      return 1;
    });
    const erased = {
      name: 'erased',
      run: vi.fn(async (now: Date) => {
        order.push(`erased:${now.toISOString()}`);
        return 3;
      }),
    };
    const { service, db } = build([timers], ['t1', 't2'], [erased]);
    expect(await service.run(NOW)).toEqual({ timers: 2, erased: 3 });
    expect(order).toEqual(['timers:t1', 'timers:t2', `erased:${NOW.toISOString()}`]);
    // A job brings its own connections and transactions: none is opened for it.
    expect(db.tx).toHaveBeenCalledTimes(2);
  });

  it('runs the jobs even without a workspace, and a failing job costs only its own count', async () => {
    const broken = { name: 'erased', run: vi.fn(async () => Promise.reject(new Error('db down'))) };
    const fine = { name: 'purged', run: vi.fn(async () => 2) };
    const { service } = build([step('timers', async () => 1)], [], [broken, fine]);
    expect(await service.run(NOW)).toEqual({ timers: 0, erased: 0, purged: 2 });
    expect(fine.run).toHaveBeenCalledWith(NOW);
  });

  it('carries on with the other steps and workspaces when a transaction cannot start', async () => {
    const { service, db } = build([step('timers', async () => 1), step('events', async () => 1)]);
    db.tx.mockRejectedValueOnce(new Error('db down'));
    expect(await service.run(NOW)).toEqual({ timers: 1, events: 2 });
  });
});
