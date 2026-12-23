import { Injectable, type OnModuleInit } from '@nestjs/common';
import { SweepRegistry } from '../notifications/sweep.js';
import { settleAutoCheckouts } from './auto-checkout.js';

/** Closes due auto check-outs in the hourly sweep too, so a record closes even when nobody looks (ADR 0009). */
@Injectable()
export class AutoCheckoutSweep implements OnModuleInit {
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
  }
}
