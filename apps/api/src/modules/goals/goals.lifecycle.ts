import { Injectable, type OnModuleInit } from '@nestjs/common';
import { EmployeeLifecycle } from '../../common/lifecycle/employee-lifecycle.js';
import { GoalsService } from './goals.service.js';

/** A leaver's open personal goals are cancelled (ADR 0019). */
@Injectable()
export class GoalsLifecycle implements OnModuleInit {
  constructor(
    private readonly lifecycle: EmployeeLifecycle,
    private readonly service: GoalsService,
  ) {}

  onModuleInit(): void {
    this.lifecycle.register({
      name: 'goals',
      deactivated: (tx, { employeeId }) => this.service.onEmployeeDeactivated(tx, employeeId),
    });
  }
}
