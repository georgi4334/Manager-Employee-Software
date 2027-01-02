import { Injectable, type OnModuleInit } from '@nestjs/common';
import { EmployeeLifecycle } from '../../common/lifecycle/employee-lifecycle.js';

/** A leaver has no plan any more (ADR 0056). */
@Injectable()
export class TeamWeekLifecycle implements OnModuleInit {
  constructor(private readonly lifecycle: EmployeeLifecycle) {}

  onModuleInit(): void {
    this.lifecycle.register({
      name: 'team-week',
      deactivated: async (tx, { employeeId }) => {
        await tx.usualWeek.deleteMany({ where: { employeeId } });
        await tx.plannedDay.deleteMany({ where: { employeeId } });
      },
    });
  }
}
