import { describe, expect, it } from 'vitest';
import { RESERVED_SWEEP_NAMES, SweepRegistry } from './sweep.js';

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

  it("refuses the name of the hook's own count", () => {
    const registry = new SweepRegistry();
    expect(RESERVED_SWEEP_NAMES).toEqual(['erased']);
    expect(() => registry.register({ name: 'erased', run })).toThrow(/erased/);
    expect(registry.list()).toEqual([]);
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
