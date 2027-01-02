import { Injectable, type OnModuleInit } from '@nestjs/common';
import { EmployeeLifecycle } from '../../common/lifecycle/employee-lifecycle.js';
import { CalendarLinksService } from './calendar-links.service.js';

/** Somebody who leaves takes no address along that still reads the company's calendar (ADR 0054). */
@Injectable()
export class CalendarLinkLifecycle implements OnModuleInit {
  constructor(
    private readonly lifecycle: EmployeeLifecycle,
    private readonly links: CalendarLinksService,
  ) {}

  onModuleInit(): void {
    this.lifecycle.register({
      name: 'calendar-link',
      deactivated: (tx, { employeeId }) => this.links.onEmployeeDeactivated(tx, employeeId),
    });
  }
}
