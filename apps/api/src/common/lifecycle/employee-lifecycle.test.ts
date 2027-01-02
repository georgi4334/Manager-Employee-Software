import { describe, expect, it, vi } from 'vitest';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { EmployeeLifecycle, type EmployeeDeactivated } from './employee-lifecycle.js';

const tx = {} as TenantTx;
const LEFT: EmployeeDeactivated = {
  actorUserId: 'u1',
  employeeId: 'e1',
  terminationDate: '2026-12-31',
  formerReportIds: ['e2'],
};

describe('EmployeeLifecycle', () => {
  it('runs the hooks in the order they were registered, each with the event', async () => {
    const lifecycle = new EmployeeLifecycle();
    const calls: string[] = [];
    lifecycle.register({
      name: 'first',
      deactivated: async (_tx, event) => void calls.push(`first:${event.employeeId}`),
    });
    lifecycle.register({
      name: 'second',
      created: async (_tx, event) => void calls.push(`second-created:${event.employeeId}`),
      deactivated: async (_tx, event) => void calls.push(`second:${event.formerReportIds.join()}`),
    });

    await lifecycle.deactivated(tx, LEFT);
    await lifecycle.created(tx, { actorUserId: 'u1', employeeId: 'e9' });

    expect(lifecycle.names()).toEqual(['first', 'second']);
    expect(calls).toEqual(['first:e1', 'second:e2', 'second-created:e9']);
  });

  it('tells who reports to whom from now on, also when it is nobody', async () => {
    const lifecycle = new EmployeeLifecycle();
    const managerChanged = vi.fn(async () => undefined);
    lifecycle.register({ name: 'checklists' });
    lifecycle.register({ name: 'one-on-ones', managerChanged });
    await lifecycle.managerChanged(tx, { employeeId: 'e1', managerId: 'e2' });
    await lifecycle.managerChanged(tx, { employeeId: 'e1', managerId: null });
    expect(managerChanged.mock.calls).toEqual([
      [tx, { employeeId: 'e1', managerId: 'e2' }],
      [tx, { employeeId: 'e1', managerId: null }],
    ]);
  });

  it('tells whose account was disabled', async () => {
    const lifecycle = new EmployeeLifecycle();
    const accountDisabled = vi.fn(async () => undefined);
    lifecycle.register({ name: 'checklists' });
    lifecycle.register({ name: 'requests', accountDisabled });
    await lifecycle.accountDisabled(tx, { userId: 'u2' });
    expect(accountDisabled.mock.calls).toEqual([[tx, { userId: 'u2' }]]);
  });

  it('skips hooks that do not handle the event and does nothing without hooks', async () => {
    const lifecycle = new EmployeeLifecycle();
    await expect(lifecycle.deactivated(tx, LEFT)).resolves.toBeUndefined();
    const created = vi.fn(async () => undefined);
    lifecycle.register({ name: 'onboarding', created });
    await lifecycle.deactivated(tx, LEFT);
    expect(created).not.toHaveBeenCalled();
  });

  it('stops at a failing hook and passes the error on, so the transaction rolls back', async () => {
    const lifecycle = new EmployeeLifecycle();
    const later = vi.fn(async () => undefined);
    lifecycle.register({
      name: 'broken',
      deactivated: async () => {
        throw new Error('boom');
      },
    });
    lifecycle.register({ name: 'later', deactivated: later });
    await expect(lifecycle.deactivated(tx, LEFT)).rejects.toThrow('boom');
    expect(later).not.toHaveBeenCalled();
  });

  it.each(['', 'Upper', '1st', 'with space', 'under_score'])('refuses the name "%s"', (name) => {
    expect(() => new EmployeeLifecycle().register({ name })).toThrow('not available');
  });

  it('refuses a name that is taken', () => {
    const lifecycle = new EmployeeLifecycle();
    lifecycle.register({ name: 'one-on-ones' });
    expect(() => lifecycle.register({ name: 'one-on-ones' })).toThrow('not available');
    expect(lifecycle.names()).toEqual(['one-on-ones']);
  });
});
