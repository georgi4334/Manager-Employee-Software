import { Injectable, type OnModuleInit } from '@nestjs/common';
import { EmployeeLifecycle } from '../../common/lifecycle/employee-lifecycle.js';
import { LeaveRequestsService } from './leave-requests.service.js';

/** Pending leave is never withdrawn: the leaver's former reports' pending requests are announced once to their new approvers (ADR 0008). */
@Injectable()
export class LeaveLifecycle implements OnModuleInit {
  constructor(
    private readonly lifecycle: EmployeeLifecycle,
    private readonly service: LeaveRequestsService,
  ) {}

  onModuleInit(): void {
    this.lifecycle.register({
      name: 'leave',
      deactivated: (tx, { formerReportIds }) =>
        this.service.notifyInheritedApprovals(tx, formerReportIds),
    });
  }
}
