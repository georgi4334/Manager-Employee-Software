import { Module } from '@nestjs/common';
import { APP_CONFIG } from '../../config/config.module.js';
import type { Env } from '../../config/env.js';
import { BackupExport } from './backup-export.js';
import { BACKUP_STORE, BackupStore } from './backup-store.js';
import { BackupService } from './backup.service.js';
import { BackupSweep } from './backup.sweep.js';

@Module({
  providers: [
    {
      provide: BACKUP_STORE,
      inject: [APP_CONFIG],
      useFactory: (env: Env) => (env.BACKUP ? new BackupStore(env.BACKUP) : null),
    },
    BackupExport,
    BackupService,
    BackupSweep,
  ],
})
export class BackupModule {}
