import { Injectable, type OnModuleInit } from '@nestjs/common';
import { SweepRegistry } from '../notifications/sweep.js';
import { remindEvents } from './calendar-reminders.js';

/** The calendar's part of the hourly sweep: event reminders, once per occurrence (ADR 0029). */
@Injectable()
export class CalendarSweep implements OnModuleInit {
  constructor(private readonly sweep: SweepRegistry) {}

  onModuleInit(): void {
    this.sweep.register({
      name: 'events',
      run: (tx, workspace) =>
        remindEvents(tx, workspace.tenantId, workspace.now, (reminder) =>
          workspace.queue('calendar.reminder', reminder),
        ),
    });
  }
}
