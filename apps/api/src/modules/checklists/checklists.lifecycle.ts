import { Injectable, type OnModuleInit } from '@nestjs/common';
import { EmployeeLifecycle } from '../../common/lifecycle/employee-lifecycle.js';
import { ChecklistsService } from './checklists.service.js';

/** A new employee gets the default onboarding; a leaver's onboarding is cancelled, their open steps elsewhere go to the HR group and the default offboarding starts from the termination date (ADR 0040). */
@Injectable()
export class ChecklistsLifecycle implements OnModuleInit {
  constructor(
    private readonly lifecycle: EmployeeLifecycle,
    private readonly service: ChecklistsService,
  ) {}

  onModuleInit(): void {
    this.lifecycle.register({
      name: 'checklists',
      created: (tx, { actorUserId, employeeId }) =>
        this.service.onEmployeeCreated(tx, actorUserId, employeeId),
      deactivated: (tx, { actorUserId, employeeId }) =>
        this.service.onEmployeeDeactivated(tx, actorUserId, employeeId),
    });
  }
}
