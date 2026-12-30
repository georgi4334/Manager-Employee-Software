import { OPEN_ATTENDANCE_REMINDER_HOURS } from '@intime/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { SweepRegistry, type SweepStep, type SweepWorkspace } from '../notifications/sweep.js';
import { AttendanceSweep } from './attendance.sweep.js';

const USER = '0192f5a0-0000-7000-8000-00000000000a';
const NOW = new Date('2026-10-26T16:30:00Z');
const AT = new Date('2026-10-26T16:00:00Z');

interface Owner {
  userId: string | null;
  status: string;
}
const ACTIVE: Owner = { userId: USER, status: 'active' };
const NOT_TOLD: Owner[] = [
  { userId: USER, status: 'inactive' },
  { userId: null, status: 'active' },
];

function registered(): readonly SweepStep[] {
  const registry = new SweepRegistry();
  new AttendanceSweep(registry).onModuleInit();
  return registry.list();
}

/** One record per owner; `claim` is what the conditional updates report. */
function setUp(owners: Owner[], claim = { count: 1 }) {
  const rows = owners.map((employee, i) => ({
    id: `r${i}`,
    autoCheckoutAt: AT,
    workDate: new Date('2026-10-26T00:00:00Z'),
    employee,
  }));
  const tx = {
    attendanceRecord: {
      findMany: vi.fn(async () => rows),
      updateMany: vi.fn(async () => claim),
    },
  };
  const zone = vi.fn(async () => 'Europe/Berlin');
  const queue = vi.fn(async () => undefined);
  const workspace: SweepWorkspace = { tenantId: 't1', now: NOW, zone, queue };
  const run = (name: string) => {
    const step = registered().find((s) => s.name === name);
    if (!step) throw new Error(`no sweep step ${name}`);
    return step.run(tx as unknown as TenantTx, workspace);
  };
  return { tx, zone, queue, run };
}

describe('AttendanceSweep', () => {
  it('registers the auto check-outs before the reminders about open records', () => {
    expect(registered().map((s) => s.name)).toEqual(['autoCheckouts', 'attendance']);
  });

  describe('auto check-outs', () => {
    it('closes due records at their moment and tells the owner the time in the workspace zone', async () => {
      const { tx, queue, run } = setUp([ACTIVE]);
      expect(await run('autoCheckouts')).toBe(1);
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
      const { queue, zone, run } = setUp(NOT_TOLD);
      expect(await run('autoCheckouts')).toBe(2);
      expect(queue).not.toHaveBeenCalled();
      expect(zone).not.toHaveBeenCalled();
    });

    it('does nothing when no record is due', async () => {
      const { tx, queue, run } = setUp([]);
      expect(await run('autoCheckouts')).toBe(0);
      expect(tx.attendanceRecord.updateMany).not.toHaveBeenCalled();
      expect(queue).not.toHaveBeenCalled();
    });
  });

  describe('records left open', () => {
    it('reports a record open for 12 hours once: claimed with a condition, the owner told the day', async () => {
      const { tx, queue, run } = setUp([ACTIVE]);
      expect(await run('attendance')).toBe(1);
      expect(tx.attendanceRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            checkOutAt: null,
            remindedAt: null,
            checkInAt: {
              lte: new Date(NOW.getTime() - OPEN_ATTENDANCE_REMINDER_HOURS * 3_600_000),
            },
            // One whose auto check-out is due closes by itself: nobody forgot it.
            OR: [{ autoCheckoutAt: null }, { autoCheckoutAt: { gt: NOW } }],
          },
        }),
      );
      expect(tx.attendanceRecord.updateMany).toHaveBeenCalledWith({
        where: { id: 'r0', remindedAt: null, checkOutAt: null },
        data: { remindedAt: NOW },
      });
      expect(queue).toHaveBeenCalledWith('attendance.reminder', {
        recipientUserId: USER,
        date: '2026-10-26',
      });
    });

    it('claims but tells nobody without an active owner with an account', async () => {
      const { queue, run } = setUp(NOT_TOLD);
      expect(await run('attendance')).toBe(2);
      expect(queue).not.toHaveBeenCalled();
    });

    it('tells nothing about a record somebody else claimed first', async () => {
      const { queue, run } = setUp([ACTIVE], { count: 0 });
      expect(await run('attendance')).toBe(0);
      expect(queue).not.toHaveBeenCalled();
    });
  });
});
