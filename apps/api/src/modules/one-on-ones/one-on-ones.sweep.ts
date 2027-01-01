import { Injectable, type OnModuleInit } from '@nestjs/common';
import { SweepRegistry } from '../notifications/sweep.js';
import { remindMeetings } from './one-on-one-reminders.js';
import { continueSeries } from './one-on-one-series.js';

/** The 1:1s' part of the hourly sweep: the next meetings of every series, and the reminder the day before (ADR 0052). */
@Injectable()
export class OneOnOnesSweep implements OnModuleInit {
  constructor(private readonly sweep: SweepRegistry) {}

  onModuleInit(): void {
    this.sweep.register({
      name: 'meetingSeries',
      run: async (tx, workspace) => continueSeries(tx, await workspace.zone(), workspace.now),
    });
    this.sweep.register({
      name: 'meetings',
      run: async (tx, workspace) =>
        remindMeetings(tx, await workspace.zone(), workspace.now, (reminder) =>
          workspace.queue('one_on_one.reminder', reminder),
        ),
    });
  }
}
