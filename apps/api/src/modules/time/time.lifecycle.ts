import { Injectable, type OnModuleInit } from '@nestjs/common';
import { EmployeeLifecycle } from '../../common/lifecycle/employee-lifecycle.js';
import { TimeService } from './time.service.js';

/** A leaver's running timer stops (ADR 0015). */
@Injectable()
export class TimeLifecycle implements OnModuleInit {
  constructor(
    private readonly lifecycle: EmployeeLifecycle,
    private readonly service: TimeService,
  ) {}

  onModuleInit(): void {
    this.lifecycle.register({
      name: 'time',
      deactivated: (tx, { employeeId }) => this.service.onEmployeeDeactivated(tx, employeeId),
    });
  }
}
