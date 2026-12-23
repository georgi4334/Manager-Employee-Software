import { describe, expect, it, vi } from 'vitest';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { SweepRegistry, type SweepWorkspace } from '../notifications/sweep.js';
import { AutoCheckoutSweep } from './auto-checkout.sweep.js';

const USER = '0192f5a0-0000-7000-8000-00000000000a';
const NOW = new Date('2026-10-26T16:30:00Z');
const AT = new Date('2026-10-26T16:00:00Z');

function setUp(due: { employee: { userId: string | null; status: string } }[]) {
  const registry = new SweepRegistry();
  new AutoCheckoutSweep(registry).onModuleInit();
  const step = registry.list().find((s) => s.name === 'autoCheckouts');
  if (!step) throw new Error('the auto check-out step is not registered');
  const rows = due.map((r, i) => ({
    id: `r${i}`,
    autoCheckoutAt: AT,
    workDate: new Date('2026-10-26T00:00:00Z'),
    ...r,
  }));
  const tx = {
    attendanceRecord: {
      findMany: vi.fn(async () => rows),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
  };
  const zone = vi.fn(async () => 'Europe/Berlin');
  const queue = vi.fn(async () => undefined);
  const workspace: SweepWorkspace = { tenantId: 't1', now: NOW, zone, queue };
  const runStep = () => step.run(tx as unknown as TenantTx, workspace);
  return { step, tx, zone, queue, runStep };
}

describe('AutoCheckoutSweep', () => {
  it('registers the auto check-outs with the sweep', () => {
    const registry = new SweepRegistry();
    new AutoCheckoutSweep(registry).onModuleInit();
    expect(registry.list().map((s) => s.name)).toEqual(['autoCheckouts']);
  });

  it('closes due records at their moment and tells the owner the time in the workspace zone', async () => {
    const { tx, queue, runStep } = setUp([{ employee: { userId: USER, status: 'active' } }]);
    expect(await runStep()).toBe(1);
    expect(tx.attendanceRecord.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { checkOutAt: null, autoCheckoutAt: { lte: NOW } } }),
    );
    expect(tx.attendanceRecord.updateMany).toHaveBeenCalledWith({
      where: { id: 'r0', checkOutAt: null },
      data: { checkOutAt: AT },
    });
    // 16:00 UTC is 17:00 in Berlin after the clocks went back.
    expect(queue).toHaveBeenCalledWith('attendance.auto_checked_out', {
      recipientUserId: USER,
      date: '2026-10-26',
      time: '17:00',
    });
  });

  it('closes but tells nobody without an active owner with an account', async () => {
    const { queue, zone, runStep } = setUp([
      { employee: { userId: USER, status: 'inactive' } },
      { employee: { userId: null, status: 'active' } },
    ]);
    expect(await runStep()).toBe(2);
    expect(queue).not.toHaveBeenCalled();
    expect(zone).not.toHaveBeenCalled();
  });

  it('does nothing when no record is due', async () => {
    const { tx, queue, runStep } = setUp([]);
    expect(await runStep()).toBe(0);
    expect(tx.attendanceRecord.updateMany).not.toHaveBeenCalled();
    expect(queue).not.toHaveBeenCalled();
  });
});
