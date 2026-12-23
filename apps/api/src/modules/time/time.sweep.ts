import { Injectable, type OnModuleInit } from '@nestjs/common';
import { SweepRegistry } from '../notifications/sweep.js';
import { remindRunningTimers } from './timer-reminders.js';

/** The time tracker's part of the hourly sweep: timers left running are reported once (ADR 0017). */
@Injectable()
export class TimeSweep implements OnModuleInit {
  constructor(private readonly sweep: SweepRegistry) {}

  onModuleInit(): void {
    this.sweep.register({
      name: 'timers',
      run: (tx, workspace) =>
        remindRunningTimers(tx, workspace.now, (reminder) =>
          workspace.queue('time.timer_reminder', reminder),
        ),
    });
  }
}
