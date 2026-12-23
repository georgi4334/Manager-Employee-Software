import { describe, expect, it, vi } from 'vitest';
import { SweepRegistry } from '../notifications/sweep.js';
import type { RetentionRunner } from './retention.runner.js';
import { RetentionSweep } from './retention.sweep.js';

describe('RetentionSweep', () => {
  it('registers the automatic erasure as the sweep job "erased", not as a workspace step', async () => {
    const registry = new SweepRegistry();
    const runner = { run: vi.fn(async () => 4) };
    new RetentionSweep(registry, runner as unknown as RetentionRunner).onModuleInit();

    expect(registry.list()).toEqual([]);
    const [job] = registry.listJobs();
    expect(job?.name).toBe('erased');
    const now = new Date('2026-12-23T03:00:00Z');
    expect(await job?.run(now)).toBe(4);
    expect(runner.run).toHaveBeenCalledWith(now);
  });

  it('passes a failing run on, so the sweep logs it and counts nothing', async () => {
    const registry = new SweepRegistry();
    const runner = { run: vi.fn(async () => Promise.reject(new Error('db down'))) };
    new RetentionSweep(registry, runner as unknown as RetentionRunner).onModuleInit();
    await expect(registry.listJobs()[0]?.run(new Date())).rejects.toThrow('db down');
  });
});
