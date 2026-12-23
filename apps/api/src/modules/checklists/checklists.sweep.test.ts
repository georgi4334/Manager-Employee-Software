import { describe, expect, it, vi } from 'vitest';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { SweepRegistry, type SweepWorkspace } from '../notifications/sweep.js';
import { ChecklistsSweep } from './checklists.sweep.js';

const USER = '0192f5a0-0000-7000-8000-00000000000a';
const NOW = new Date('2026-10-26T10:00:00Z');

/** One open step due tomorrow; `claim` is what the conditional update reports. */
function setUp(assignee: { userId: string | null; status: string }, claim = { count: 1 }) {
  const registry = new SweepRegistry();
  new ChecklistsSweep(registry).onModuleInit();
  const item = {
    id: 'i1',
    checklistId: 'c1',
    dueDate: new Date('2026-10-27T00:00:00Z'),
    assignee,
  };
  const tx = {
    tenant: { findUnique: vi.fn(async () => ({ defaultTimezone: 'UTC' })) },
    checklistItem: {
      findMany: vi.fn(async () => [item]),
      updateMany: vi.fn(async () => claim),
    },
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
    if (!step) throw new Error('the checklist reminders are not registered');
    return step.run(tx as unknown as TenantTx, workspace);
  };
  return { registry, tx, queue, run };
}

describe('ChecklistsSweep', () => {
  it('registers the checklist reminders', () => {
    const { registry } = setUp({ userId: USER, status: 'active' });
    expect(registry.list().map((s) => s.name)).toEqual(['checklists']);
  });

  it('reminds the assignee of a step due tomorrow once, with the checklist and the day', async () => {
    const { tx, queue, run } = setUp({ userId: USER, status: 'active' });
    expect(await run()).toBe(1);
    expect(tx.tenant.findUnique).toHaveBeenCalledWith({
      where: { id: 't1' },
      select: { defaultTimezone: true },
    });
    expect(tx.checklistItem.updateMany).toHaveBeenCalledWith({
      where: { id: 'i1', remindedAt: null, doneAt: null },
      data: { remindedAt: NOW },
    });
    expect(queue).toHaveBeenCalledWith('checklist.due', {
      recipientUserId: USER,
      checklistId: 'c1',
      date: '2026-10-27',
    });
  });

  it('claims but tells nobody when the assignee is not active', async () => {
    const { queue, run } = setUp({ userId: USER, status: 'inactive' });
    expect(await run()).toBe(1);
    expect(queue).not.toHaveBeenCalled();
  });

  it('tells nothing about a step somebody else claimed first', async () => {
    const { queue, run } = setUp({ userId: USER, status: 'active' }, { count: 0 });
    expect(await run()).toBe(0);
    expect(queue).not.toHaveBeenCalled();
  });
});
