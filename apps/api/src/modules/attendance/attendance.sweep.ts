import { Injectable, type OnModuleInit } from '@nestjs/common';
import { SweepRegistry } from '../notifications/sweep.js';
import { settleAutoCheckouts } from './auto-checkout.js';
import { remindOpenRecords } from './open-record-reminders.js';

/**
 * Attendance's part of the hourly sweep (ADR 0009, ADR 0017). Due auto check-outs close first, at their own moment,
 * so a record closes even when nobody looks and is never reported; then records still open after 12 hours are
 * reported once.
 */
@Injectable()
export class AttendanceSweep implements OnModuleInit {
  constructor(private readonly sweep: SweepRegistry) {}

  onModuleInit(): void {
    this.sweep.register({
      name: 'autoCheckouts',
      run: (tx, workspace) =>
        settleAutoCheckouts(tx, {
          now: workspace.now,
          zone: () => workspace.zone(),
          notify: (notice) => workspace.queue('attendance.auto_checked_out', notice),
        }),
    });
    this.sweep.register({
      name: 'attendance',
      run: (tx, workspace) =>
        remindOpenRecords(tx, workspace.now, (reminder) =>
          workspace.queue('attendance.reminder', reminder),
        ),
    });
  }
}
