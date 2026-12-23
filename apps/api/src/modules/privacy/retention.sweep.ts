import { Injectable, type OnModuleInit } from '@nestjs/common';
import { SweepRegistry } from '../notifications/sweep.js';
import { RetentionRunner } from './retention.runner.js';

/**
 * The automatic erasure of former employees (ADR 0027) as a job of the hourly sweep, counted as `erased`. It is a job,
 * not a workspace step: it lists the workspaces itself, checks each once a day and erases every person in a
 * transaction of its own (ErasureService).
 */
@Injectable()
export class RetentionSweep implements OnModuleInit {
  constructor(
    private readonly sweep: SweepRegistry,
    private readonly runner: RetentionRunner,
  ) {}

  onModuleInit(): void {
    this.sweep.registerJob({ name: 'erased', run: (now) => this.runner.run(now) });
  }
}
