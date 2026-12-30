import { Injectable, type OnModuleInit } from '@nestjs/common';
import { SweepRegistry } from '../notifications/sweep.js';
import { BackupService } from './backup.service.js';

/** The daily backup (ADR 0048) as a job of the hourly sweep, counted as `backups`: it covers all workspaces at once. */
@Injectable()
export class BackupSweep implements OnModuleInit {
  constructor(
    private readonly sweep: SweepRegistry,
    private readonly backups: BackupService,
  ) {}

  onModuleInit(): void {
    this.sweep.registerJob({ name: 'backups', run: (now) => this.backups.run(now) });
  }
}
