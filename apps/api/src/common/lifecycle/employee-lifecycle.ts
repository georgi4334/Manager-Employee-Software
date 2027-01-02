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

/** Somebody reports to another person from now on, or to nobody; inside the transaction that changed it. */
export interface EmployeeManagerChanged {
  readonly employeeId: string;
  readonly managerId: string | null;
}

/** An account was disabled and the person stays (a departure is `deactivated`), inside the transaction that did it. */
export interface AccountDisabled {
  readonly userId: string;
}

/** What a module does when an employee starts, leaves, gets a new manager or loses the account (docs/adr/0047-module-boundaries.md). */
export interface EmployeeHooks {
  /** The module, for errors and tests, e.g. `checklists`. */
  readonly name: string;
  created?(tx: TenantTx, event: EmployeeCreated): Promise<void>;
  deactivated?(tx: TenantTx, event: EmployeeDeactivated): Promise<void>;
  /** Not called for the reports of a leaver, who move up: `deactivated` names them. */
  managerChanged?(tx: TenantTx, event: EmployeeManagerChanged): Promise<void>;
  /** Not called for a leaver, whose account ends as well: `deactivated` is. */
  accountDisabled?(tx: TenantTx, event: AccountDisabled): Promise<void>;
}

const HOOK_NAME = /^[a-z][a-z0-9-]*$/;

/**
 * Modules register their reactions to an employee's start, departure, new manager and disabled account here at startup,
 * so the employees, organization and users modules do not import them. Hooks run in the order they were registered, in the employee's
 * transaction: a failing hook rolls the whole change back. They must not depend on each other.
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

  async managerChanged(tx: TenantTx, event: EmployeeManagerChanged): Promise<void> {
    for (const hooks of this.hooks.values()) await hooks.managerChanged?.(tx, event);
  }

  async accountDisabled(tx: TenantTx, event: AccountDisabled): Promise<void> {
    for (const hooks of this.hooks.values()) await hooks.accountDisabled?.(tx, event);
  }
}
