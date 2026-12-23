import { Injectable } from '@nestjs/common';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import type { EventParams, EventType } from './events.js';

/** What a sweep step gets for one workspace, besides the transaction. */
export interface SweepWorkspace {
  readonly tenantId: string;
  readonly now: Date;
  /** The workspace time zone, looked up when first asked. */
  zone(): Promise<string>;
  /** Queues a notification event in the same transaction; the params are validated like every event. */
  queue<T extends EventType>(type: T, params: EventParams<T>): Promise<void>;
}

/** Timed work of a module that the hourly sweep runs for every workspace (docs/adr/0017-integrations.md). */
export interface SweepStep {
  /** The step's count in the sweep's stats and in the hook's answer, e.g. `autoCheckouts`. */
  readonly name: string;
  /** Runs inside the workspace's transaction (RLS applies) and says how much it did. */
  run(tx: TenantTx, workspace: SweepWorkspace): Promise<number>;
}

/** The counts the sweep and its hook already answer with. */
export const RESERVED_SWEEP_NAMES: readonly string[] = [
  'attendance',
  'timers',
  'events',
  'checklists',
  'erased',
];

const STEP_NAME = /^[a-z][A-Za-z0-9]*$/;

/**
 * Modules register their timed work here at startup, so the sweep runs it without knowing the modules
 * (docs/adr/0047-module-boundaries.md). Steps run before the sweep's own reminders, in the order they were
 * registered, so what they settle is never reminded about.
 */
@Injectable()
export class SweepRegistry {
  private readonly steps = new Map<string, SweepStep>();

  register(step: SweepStep): void {
    const taken = RESERVED_SWEEP_NAMES.includes(step.name) || this.steps.has(step.name);
    if (!STEP_NAME.test(step.name) || taken) {
      throw new Error(`The sweep step name "${step.name}" is not available`);
    }
    this.steps.set(step.name, step);
  }

  list(): readonly SweepStep[] {
    return [...this.steps.values()];
  }
}
