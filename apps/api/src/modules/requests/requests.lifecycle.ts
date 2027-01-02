import { Injectable, type OnModuleInit } from '@nestjs/common';
import { EmployeeLifecycle } from '../../common/lifecycle/employee-lifecycle.js';
import { RequestsService } from './requests.service.js';

/** A leaver's open requests end. What they, or somebody who cannot sign in any more, took care of goes to HR (ADR 0055). */
@Injectable()
export class RequestsLifecycle implements OnModuleInit {
  constructor(
    private readonly lifecycle: EmployeeLifecycle,
    private readonly service: RequestsService,
  ) {}

  onModuleInit(): void {
    this.lifecycle.register({
      name: 'requests',
      deactivated: (tx, { employeeId }) => this.service.onEmployeeDeactivated(tx, employeeId),
      accountDisabled: (tx, { userId }) => this.service.onAccountDisabled(tx, userId),
    });
  }
}
