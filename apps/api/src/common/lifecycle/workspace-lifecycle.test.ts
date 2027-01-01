import { describe, expect, it, vi } from 'vitest';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { WorkspaceLifecycle } from './workspace-lifecycle.js';

const tx = {} as TenantTx;
const MOVED = { from: 'UTC', to: 'Europe/Sofia' };

describe('WorkspaceLifecycle', () => {
  it('tells every module about a new time zone, in the order they registered', async () => {
    const lifecycle = new WorkspaceLifecycle();
    await expect(lifecycle.timeZoneChanged(tx, MOVED)).resolves.toBeUndefined();
    const calls: string[] = [];
    for (const name of ['one-on-ones', 'attendance']) {
      lifecycle.register({
        name,
        timeZoneChanged: async (_tx, { from, to }) => void calls.push(`${name}:${from}>${to}`),
      });
    }
    await lifecycle.timeZoneChanged(tx, MOVED);
    expect(calls).toEqual(['one-on-ones:UTC>Europe/Sofia', 'attendance:UTC>Europe/Sofia']);
    expect(lifecycle.names()).toEqual(['one-on-ones', 'attendance']);
  });

  it('stops at a failing hook, so the change is rolled back', async () => {
    const lifecycle = new WorkspaceLifecycle();
    const later = vi.fn(async () => undefined);
    lifecycle.register({ name: 'first', timeZoneChanged: () => Promise.reject(new Error('no')) });
    lifecycle.register({ name: 'second', timeZoneChanged: later });
    await expect(lifecycle.timeZoneChanged(tx, MOVED)).rejects.toThrow('no');
    expect(later).not.toHaveBeenCalled();
  });

  it('refuses a name that is taken or malformed', () => {
    const lifecycle = new WorkspaceLifecycle();
    const timeZoneChanged = async () => undefined;
    lifecycle.register({ name: 'one-on-ones', timeZoneChanged });
    for (const name of ['one-on-ones', 'One On Ones', '']) {
      expect(() => lifecycle.register({ name, timeZoneChanged })).toThrow('is not available');
    }
  });
});
