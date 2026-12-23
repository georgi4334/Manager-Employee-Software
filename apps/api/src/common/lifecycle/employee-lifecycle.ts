import { Injectable } from '@nestjs/common';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

/** A new employee record, inside the transaction that created it. */
export interface EmployeeCreated {
  readonly actorUserId: string;
  readonly employeeId: string;
}

/**
 * A deactivation, inside its transaction. By then the account is disabled, the reports have moved up to the leaver's
 * manager (ADR 0007), and the record is `inactive` with its termination date.
 */
export interface EmployeeDeactivated {
  readonly actorUserId: string;
  readonly employeeId: string;
  /** `YYYY-MM-DD`. */
  readonly terminationDate: string;
  /** Who reported to the leaver before; they now report to the leaver's manager. */
  readonly formerReportIds: readonly string[];
}

/** What a module does when an employee starts or leaves (docs/adr/0047-module-boundaries.md). */
export interface EmployeeHooks {
  /** The module, for errors and tests, e.g. `checklists`. */
  readonly name: string;
  created?(tx: TenantTx, event: EmployeeCreated): Promise<void>;
  deactivated?(tx: TenantTx, event: EmployeeDeactivated): Promise<void>;
}

const HOOK_NAME = /^[a-z][a-z0-9-]*$/;

/**
 * Modules register their reactions to an employee's start and departure here at startup, so the employees module
 * does not import them. Hooks run in the order they were registered, in the employee's transaction: a failing hook
 * rolls the whole change back. They must not depend on each other.
 */
@Injectable()
export class EmployeeLifecycle {
  private readonly hooks = new Map<string, EmployeeHooks>();

  register(hooks: EmployeeHooks): void {
    if (!HOOK_NAME.test(hooks.name) || this.hooks.has(hooks.name)) {
      throw new Error(`The employee hook name "${hooks.name}" is not available`);
    }
    this.hooks.set(hooks.name, hooks);
  }

  names(): readonly string[] {
    return [...this.hooks.keys()];
  }

  async created(tx: TenantTx, event: EmployeeCreated): Promise<void> {
    for (const hooks of this.hooks.values()) await hooks.created?.(tx, event);
  }

  async deactivated(tx: TenantTx, event: EmployeeDeactivated): Promise<void> {
    for (const hooks of this.hooks.values()) await hooks.deactivated?.(tx, event);
  }
}
