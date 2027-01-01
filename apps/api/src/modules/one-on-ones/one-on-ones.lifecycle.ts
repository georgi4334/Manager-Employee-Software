import { Injectable, type OnModuleInit } from '@nestjs/common';
import { EmployeeLifecycle } from '../../common/lifecycle/employee-lifecycle.js';
import { WorkspaceLifecycle } from '../../common/lifecycle/workspace-lifecycle.js';
import { keepClockTimes } from './one-on-one-series.js';
import { OneOnOnesService } from './one-on-ones.service.js';

/**
 * Planned 1:1 meetings end when somebody leaves or gets a new manager; held ones stay (ADR 0020, ADR 0052). In a new time
 * zone a series keeps its clock time.
 */
@Injectable()
export class OneOnOnesLifecycle implements OnModuleInit {
  constructor(
    private readonly lifecycle: EmployeeLifecycle,
    private readonly workspace: WorkspaceLifecycle,
    private readonly service: OneOnOnesService,
  ) {}

  onModuleInit(): void {
    this.lifecycle.register({
      name: 'one-on-ones',
      deactivated: (tx, { employeeId }) => this.service.onEmployeeDeactivated(tx, employeeId),
      managerChanged: (tx, { employeeId, managerId }) =>
        this.service.onManagerChanged(tx, employeeId, managerId),
    });
    this.workspace.register({
      name: 'one-on-ones',
      timeZoneChanged: (tx, zones) => keepClockTimes(tx, zones, new Date()),
    });
  }
}
