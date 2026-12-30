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
  /** Runs in a transaction of its own inside the workspace (RLS applies) and says how much it did. */
  run(tx: TenantTx, workspace: SweepWorkspace): Promise<number>;
}

/**
 * Work that does not fit one workspace's transaction, e.g. the automatic erasure (ADR 0027), which lists the workspaces
 * itself and erases each person in a transaction of its own. A job runs once per sweep, after the workspace steps; it
 * keeps its own pace (retention checks a workspace once a day) and handles its own errors per workspace.
 */
export interface SweepJob {
  /** Its count in the sweep's stats and in the hook's answer, e.g. `erased`. */
  readonly name: string;
  run(now: Date): Promise<number>;
}

const STEP_NAME = /^[a-z][A-Za-z0-9]*$/;

/**
 * Modules register their timed work here at startup, so the sweep runs it without knowing the modules
 * (docs/adr/0047-module-boundaries.md). Steps run in the order they were registered, each in its own transaction, so a
 * failing one costs only its own work. A module that wants an order between its own steps registers them in that order,
 * but a step must not rely on an earlier one having worked. Jobs run after the steps, in the order they were
 * registered. Steps and jobs share one set of names.
 */
@Injectable()
export class SweepRegistry {
  private readonly steps = new Map<string, SweepStep>();
  private readonly jobs = new Map<string, SweepJob>();

  register(step: SweepStep): void {
    this.claim(step.name);
    this.steps.set(step.name, step);
  }

  registerJob(job: SweepJob): void {
    this.claim(job.name);
    this.jobs.set(job.name, job);
  }

  list(): readonly SweepStep[] {
    return [...this.steps.values()];
  }

  listJobs(): readonly SweepJob[] {
    return [...this.jobs.values()];
  }

  private claim(name: string): void {
    if (!STEP_NAME.test(name) || this.steps.has(name) || this.jobs.has(name)) {
      throw new Error(`The sweep step name "${name}" is not available`);
    }
  }
}
