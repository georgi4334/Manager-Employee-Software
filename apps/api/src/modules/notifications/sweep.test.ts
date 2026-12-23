import { describe, expect, it } from 'vitest';
import { SweepRegistry } from './sweep.js';

const run = async () => 0;

describe('SweepRegistry', () => {
  it('lists the steps in the order they were registered', () => {
    const registry = new SweepRegistry();
    registry.register({ name: 'autoCheckouts', run });
    registry.register({ name: 'expiredInvites2', run });
    expect(registry.list().map((step) => step.name)).toEqual(['autoCheckouts', 'expiredInvites2']);
  });

  it('refuses a name that is already taken', () => {
    const registry = new SweepRegistry();
    registry.register({ name: 'autoCheckouts', run });
    expect(() => registry.register({ name: 'autoCheckouts', run })).toThrow(/autoCheckouts/);
    expect(registry.list()).toHaveLength(1);
  });

  it('lists the jobs apart from the steps, in the order they were registered', () => {
    const registry = new SweepRegistry();
    registry.register({ name: 'timers', run });
    registry.registerJob({ name: 'erased', run });
    registry.registerJob({ name: 'purged', run });
    expect(registry.list().map((step) => step.name)).toEqual(['timers']);
    expect(registry.listJobs().map((job) => job.name)).toEqual(['erased', 'purged']);
  });

  it('keeps one set of names for steps and jobs, since both are counted under their name', () => {
    const registry = new SweepRegistry();
    registry.registerJob({ name: 'erased', run });
    expect(() => registry.register({ name: 'erased', run })).toThrow(/erased/);
    registry.register({ name: 'timers', run });
    expect(() => registry.registerJob({ name: 'timers', run })).toThrow(/timers/);
    expect(() => registry.registerJob({ name: 'Erased', run })).toThrow();
    expect(registry.list()).toHaveLength(1);
    expect(registry.listJobs()).toHaveLength(1);
  });

  it('refuses names that are not one camelCase word', () => {
    const registry = new SweepRegistry();
    for (const name of [
      '',
      '__proto__',
      'AutoCheckouts',
      'auto-checkouts',
      'auto checkouts',
      '2fa',
    ]) {
      expect(() => registry.register({ name, run }), name).toThrow();
    }
    expect(registry.list()).toEqual([]);
  });
});
