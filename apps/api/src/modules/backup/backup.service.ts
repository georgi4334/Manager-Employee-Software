import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { APP_CONFIG } from '../../config/config.module.js';
import type { Env } from '../../config/env.js';
import { Alerts, type Monitor } from '../../infrastructure/alerts/alerts.js';
import { BackupExport } from './backup-export.js';
import { packLines } from './backup-file.js';
import { BACKUP_STORE, type BackupStore } from './backup-store.js';

/** Expected some time after midnight UTC; the hook runs hourly and may be late, so half a day of margin. */
export const BACKUP_MONITOR: Monitor = {
  slug: 'database-backup',
  crontab: '0 0 * * *',
  marginMinutes: 12 * 60,
};

/**
 * One file per UTC day; the name is what makes it "once a day", for every instance. A developer who tries it out on the
 * same bucket must not take the day's place, so anything but production says what it is.
 */
export function backupName(now: Date, environment: Env['NODE_ENV']): string {
  const from = environment === 'production' ? '' : `${environment}-`;
  return `intime-${from}${now.toISOString().slice(0, 10)}.jsonl.gz.age`;
}

/** Makes the day's encrypted backup and stores it (docs/adr/0048-backups-and-error-alerts.md). */
@Injectable()
export class BackupService implements OnApplicationBootstrap {
  private readonly logger = new Logger(BackupService.name);
  private running?: Promise<number>;
  /** The last backup this process stored or saw, so the other sweeps of the day ask nobody. */
  private done?: string;

  constructor(
    @Inject(APP_CONFIG) private readonly env: Env,
    @Inject(BACKUP_STORE) private readonly store: Pick<BackupStore, 'has' | 'put'> | null,
    private readonly source: BackupExport,
    private readonly alerts: Alerts,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.store && this.env.IS_PRODUCTION) {
      this.logger.warn('Database backups are off: BACKUP_S3_ENDPOINT and the others are not set');
    }
  }

  /** The number of backups made: 1 for the first sweep of a day, else 0. Sweeps at the same time share one run. */
  run(now = new Date()): Promise<number> {
    this.running ??= this.runOnce(now).finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async runOnce(now: Date): Promise<number> {
    const name = backupName(now, this.env.NODE_ENV);
    if (!this.store || !this.env.BACKUP || this.done === name) return 0;

    const made = !(await this.store.has(name)) && (await this.make(name, now));
    this.done = name;
    this.alerts.checkIn(BACKUP_MONITOR);
    return made ? 1 : 0;
  }

  private async make(name: string, now: Date): Promise<boolean> {
    const recipient = this.env.BACKUP!.recipient;
    const folder = await mkdtemp(path.join(tmpdir(), 'intime-backup-'));
    try {
      const { written: file, rows } = await this.source.run(
        { now, release: this.env.RELEASE },
        (lines) => packLines(lines, recipient, path.join(folder, name)),
      );
      if ((await this.store!.put(name, file)) === 'exists') return false;
      this.logger.log(
        {
          name,
          bytes: file.bytes,
          tables: Object.keys(rows).length,
          rows: Object.values(rows).reduce((sum, count) => sum + count, 0),
        },
        'Database backup stored',
      );
      return true;
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }
}
