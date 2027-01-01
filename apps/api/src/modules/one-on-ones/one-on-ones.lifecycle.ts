import { Injectable, type OnModuleInit } from '@nestjs/common';
import { EmployeeLifecycle } from '../../common/lifecycle/employee-lifecycle.js';
import { OneOnOnesService } from './one-on-ones.service.js';

/** Planned 1:1 meetings end when somebody leaves or gets a new manager; held ones stay (ADR 0020, ADR 0052). */
@Injectable()
export class OneOnOnesLifecycle implements OnModuleInit {
  constructor(
    private readonly lifecycle: EmployeeLifecycle,
    private readonly service: OneOnOnesService,
  ) {}

  onModuleInit(): void {
    this.lifecycle.register({
      name: 'one-on-ones',
      deactivated: (tx, { employeeId }) => this.service.onEmployeeDeactivated(tx, employeeId),
      managerChanged: (tx, { employeeId, managerId }) =>
        this.service.onManagerChanged(tx, employeeId, managerId),
    });
  }
}
