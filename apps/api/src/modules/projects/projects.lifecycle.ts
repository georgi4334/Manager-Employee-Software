import { Injectable, type OnModuleInit } from '@nestjs/common';
import { EmployeeLifecycle } from '../../common/lifecycle/employee-lifecycle.js';
import { AssignmentsService } from './assignments.service.js';

/** A leaver's running assignments end at the termination date, future ones go, and they stop leading projects and holding open tasks (ADR 0013, 0014). */
@Injectable()
export class ProjectsLifecycle implements OnModuleInit {
  constructor(
    private readonly lifecycle: EmployeeLifecycle,
    private readonly service: AssignmentsService,
  ) {}

  onModuleInit(): void {
    this.lifecycle.register({
      name: 'projects',
      deactivated: (tx, { employeeId, terminationDate }) =>
        this.service.onEmployeeDeactivated(tx, employeeId, terminationDate),
    });
  }
}
