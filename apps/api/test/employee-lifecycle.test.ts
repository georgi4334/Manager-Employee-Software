import { describe, expect, it, vi } from 'vitest';
import {
  EmployeeLifecycle,
  type EmployeeDeactivated,
} from '../src/common/lifecycle/employee-lifecycle.js';
import { WorkspaceLifecycle } from '../src/common/lifecycle/workspace-lifecycle.js';
import type { TenantTx } from '../src/infrastructure/tenancy/tenant-context.js';
import type { ChecklistsService } from '../src/modules/checklists/checklists.service.js';
import { ChecklistsLifecycle } from '../src/modules/checklists/checklists.lifecycle.js';
import type { GoalsService } from '../src/modules/goals/goals.service.js';
import { GoalsLifecycle } from '../src/modules/goals/goals.lifecycle.js';
import type { LeaveRequestsService } from '../src/modules/leave/leave-requests.service.js';
import { LeaveLifecycle } from '../src/modules/leave/leave.lifecycle.js';
import type { OneOnOnesService } from '../src/modules/one-on-ones/one-on-ones.service.js';
import { OneOnOnesLifecycle } from '../src/modules/one-on-ones/one-on-ones.lifecycle.js';
import type { AssignmentsService } from '../src/modules/projects/assignments.service.js';
import { ProjectsLifecycle } from '../src/modules/projects/projects.lifecycle.js';
import type { TimeService } from '../src/modules/time/time.service.js';
import { TimeLifecycle } from '../src/modules/time/time.lifecycle.js';

const tx = {} as TenantTx;
const LEFT: EmployeeDeactivated = {
  actorUserId: 'actor',
  employeeId: 'leaver',
  terminationDate: '2026-12-31',
  formerReportIds: ['report-1', 'report-2'],
};

/** Each module's hooks pass the right parts of the event to its own service. */
describe('employee hooks of the modules', () => {
  function registered() {
    const lifecycle = new EmployeeLifecycle();
    const projects = { onEmployeeDeactivated: vi.fn(async () => undefined) };
    const time = { onEmployeeDeactivated: vi.fn(async () => undefined) };
    const goals = { onEmployeeDeactivated: vi.fn(async () => undefined) };
    const oneOnOnes = { onEmployeeDeactivated: vi.fn(async () => undefined) };
    const leave = { notifyInheritedApprovals: vi.fn(async () => undefined) };
    const checklists = {
      onEmployeeCreated: vi.fn(async () => undefined),
      onEmployeeDeactivated: vi.fn(async () => undefined),
    };
    new ProjectsLifecycle(lifecycle, projects as unknown as AssignmentsService).onModuleInit();
    new TimeLifecycle(lifecycle, time as unknown as TimeService).onModuleInit();
    new GoalsLifecycle(lifecycle, goals as unknown as GoalsService).onModuleInit();
    new OneOnOnesLifecycle(
      lifecycle,
      new WorkspaceLifecycle(),
      oneOnOnes as unknown as OneOnOnesService,
    ).onModuleInit();
    new LeaveLifecycle(lifecycle, leave as unknown as LeaveRequestsService).onModuleInit();
    new ChecklistsLifecycle(lifecycle, checklists as unknown as ChecklistsService).onModuleInit();
    return { lifecycle, projects, time, goals, oneOnOnes, leave, checklists };
  }

  it('hands a departure to every module with what it needs', async () => {
    const m = registered();
    await m.lifecycle.deactivated(tx, LEFT);

    expect(m.projects.onEmployeeDeactivated).toHaveBeenCalledWith(tx, 'leaver', '2026-12-31');
    expect(m.time.onEmployeeDeactivated).toHaveBeenCalledWith(tx, 'leaver');
    expect(m.goals.onEmployeeDeactivated).toHaveBeenCalledWith(tx, 'leaver');
    expect(m.oneOnOnes.onEmployeeDeactivated).toHaveBeenCalledWith(tx, 'leaver');
    expect(m.leave.notifyInheritedApprovals).toHaveBeenCalledWith(tx, ['report-1', 'report-2']);
    expect(m.checklists.onEmployeeDeactivated).toHaveBeenCalledWith(tx, 'actor', 'leaver');
    expect(m.checklists.onEmployeeCreated).not.toHaveBeenCalled();
  });

  it('starts only the onboarding for a new employee', async () => {
    const m = registered();
    await m.lifecycle.created(tx, { actorUserId: 'actor', employeeId: 'new' });

    expect(m.checklists.onEmployeeCreated).toHaveBeenCalledWith(tx, 'actor', 'new');
    for (const service of [m.projects, m.time, m.goals, m.oneOnOnes]) {
      expect(service.onEmployeeDeactivated).not.toHaveBeenCalled();
    }
    expect(m.leave.notifyInheritedApprovals).not.toHaveBeenCalled();
  });
});
