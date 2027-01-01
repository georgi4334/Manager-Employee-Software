import { Injectable } from '@nestjs/common';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

/** The workspace has another time zone from now on; inside the transaction that changed it. */
export interface TimeZoneChanged {
  readonly from: string;
  readonly to: string;
}

/** What a module does when the workspace itself changes (docs/adr/0047-module-boundaries.md). */
export interface WorkspaceHooks {
  /** The module, for errors and tests, e.g. `one-on-ones`. */
  readonly name: string;
  timeZoneChanged(tx: TenantTx, event: TimeZoneChanged): Promise<void>;
}

const HOOK_NAME = /^[a-z][a-z0-9-]*$/;

/**
 * Modules register their reactions to a new time zone here at startup, so the workspace module does not import them. The
 * twin of `EmployeeLifecycle`: hooks run in the order they were registered, and a failing one rolls the change back.
 */
@Injectable()
export class WorkspaceLifecycle {
  private readonly hooks = new Map<string, WorkspaceHooks>();

  register(hooks: WorkspaceHooks): void {
    if (!HOOK_NAME.test(hooks.name) || this.hooks.has(hooks.name)) {
      throw new Error(`The workspace hook name "${hooks.name}" is not available`);
    }
    this.hooks.set(hooks.name, hooks);
  }

  names(): readonly string[] {
    return [...this.hooks.keys()];
  }

  async timeZoneChanged(tx: TenantTx, event: TimeZoneChanged): Promise<void> {
    for (const hooks of this.hooks.values()) await hooks.timeZoneChanged(tx, event);
  }
}
