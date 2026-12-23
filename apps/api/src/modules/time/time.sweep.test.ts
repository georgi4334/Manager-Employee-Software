import { RUNNING_TIMER_REMINDER_HOURS } from '@intime/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { SweepRegistry, type SweepWorkspace } from '../notifications/sweep.js';
import { TimeSweep } from './time.sweep.js';

const USER = '0192f5a0-0000-7000-8000-00000000000a';
const NOW = new Date('2026-10-26T20:00:00Z');

/** One running timer per owner; `claim` is what the conditional updates report. */
function setUp(owners: { userId: string | null; status: string }[], claim = { count: 1 }) {
  const registry = new SweepRegistry();
  new TimeSweep(registry).onModuleInit();
  const rows = owners.map((employee, i) => ({
    id: `t${i}`,
    workDate: new Date('2026-10-26T00:00:00Z'),
    employee,
  }));
  const tx = {
    timeEntry: { findMany: vi.fn(async () => rows), updateMany: vi.fn(async () => claim) },
  };
  const queue = vi.fn(async () => undefined);
  const workspace: SweepWorkspace = {
    tenantId: 't1',
    now: NOW,
    zone: async () => 'UTC',
    queue,
  };
  const [step] = registry.list();
  const run = () => {
    if (!step) throw new Error('the timer reminders are not registered');
    return step.run(tx as unknown as TenantTx, workspace);
  };
  return { registry, tx, queue, run };
}

describe('TimeSweep', () => {
  it('registers the reminders about timers left running', () => {
    const { registry } = setUp([]);
    expect(registry.list().map((s) => s.name)).toEqual(['timers']);
  });

  it('reports a timer running for 10 hours once: claimed with a condition, the owner told the day', async () => {
    const { tx, queue, run } = setUp([{ userId: USER, status: 'active' }]);
    expect(await run()).toBe(1);
    expect(tx.timeEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          source: 'timer',
          endedAt: null,
          remindedAt: null,
          startedAt: { lte: new Date(NOW.getTime() - RUNNING_TIMER_REMINDER_HOURS * 3_600_000) },
        },
      }),
    );
    expect(tx.timeEntry.updateMany).toHaveBeenCalledWith({
      where: { id: 't0', remindedAt: null, endedAt: null },
      data: { remindedAt: NOW },
    });
    expect(queue).toHaveBeenCalledWith('time.timer_reminder', {
      recipientUserId: USER,
      date: '2026-10-26',
    });
  });

  it('claims but tells nobody without an active owner with an account', async () => {
    const { queue, run } = setUp([
      { userId: USER, status: 'inactive' },
      { userId: null, status: 'active' },
    ]);
    expect(await run()).toBe(2);
    expect(queue).not.toHaveBeenCalled();
  });

  it('tells nothing about a timer somebody else claimed first', async () => {
    const { queue, run } = setUp([{ userId: USER, status: 'active' }], { count: 0 });
    expect(await run()).toBe(0);
    expect(queue).not.toHaveBeenCalled();
  });
});
