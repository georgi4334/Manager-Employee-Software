import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { Logger } from '@nestjs/common';
import { testEnv } from '../../../test/helpers.js';
import type { Env } from '../../config/env.js';
import type { Alerts } from '../../infrastructure/alerts/alerts.js';
import type { BackupExport } from './backup-export.js';
import type { PackedFile } from './backup-file.js';
import { BACKUP_MONITOR, BackupService, backupName } from './backup.service.js';

const BACKUP = {
  BACKUP_S3_ENDPOINT: 'https://account.eu.r2.cloudflarestorage.com',
  BACKUP_S3_BUCKET: 'backups',
  BACKUP_S3_ACCESS_KEY_ID: 'id',
  BACKUP_S3_SECRET_ACCESS_KEY: 'secret',
  BACKUP_AGE_RECIPIENT: 'age1ql3z7hjy54pw3hyww5ayyfg7zqgvc7w3j2elw8zmrj2kg5sfn9aqmcac8p',
};
const at = (time: string) => new Date(time);

function setup(env: Env = testEnv(BACKUP)) {
  const files: { path: string; content: string }[] = [];
  const store = {
    has: vi.fn<(name: string) => Promise<boolean>>(async () => false),
    put: vi.fn(async (_name: string, file: PackedFile): Promise<'stored' | 'exists'> => {
      files.push({ path: file.path, content: await readFile(file.path, 'latin1') });
      return 'stored';
    }),
  };
  async function* lines() {
    yield '{"name":"Maria"}';
  }
  const source = {
    run: vi.fn(async (_info: unknown, write: (l: AsyncIterable<string>) => Promise<unknown>) => ({
      written: await write(lines()),
      rows: { employee: 1 },
    })),
  };
  const checkIn = vi.fn();
  const service = () =>
    new BackupService(
      env,
      env.BACKUP ? store : null,
      source as unknown as BackupExport,
      { checkIn } as unknown as Alerts,
    );
  return { service: service(), another: service, store, source, checkIn, files };
}

describe('BackupService', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('names one file per day, by UTC, and never like the one of production', () => {
    const name = 'intime-2027-01-04.jsonl.gz.age';
    expect(backupName(at('2027-01-04T23:59:59Z'), 'production')).toBe(name);
    expect(backupName(at('2027-01-05T01:30:00+02:00'), 'production')).toBe(name);
    expect(backupName(at('2027-01-04T23:59:59Z'), 'development')).toBe(
      'intime-development-2027-01-04.jsonl.gz.age',
    );
  });

  it('stores an encrypted file on the first sweep of a day and checks in', async () => {
    const { service, store, checkIn, files } = setup();
    expect(await service.run(at('2027-01-04T00:17:00Z'))).toBe(1);
    expect(store.put.mock.calls[0]![0]).toBe('intime-test-2027-01-04.jsonl.gz.age');
    expect(files[0]!.content).toMatch(/^age-encryption\.org\/v1/);
    expect(files[0]!.content).not.toContain('Maria');
    expect(checkIn).toHaveBeenCalledExactlyOnceWith(BACKUP_MONITOR);
    expect(existsSync(files[0]!.path)).toBe(false);
  });

  it('asks nobody again that day, and makes the next one the day after', async () => {
    const { service, store, checkIn } = setup();
    await service.run(at('2027-01-04T00:17:00Z'));
    expect(await service.run(at('2027-01-04T23:17:00Z'))).toBe(0);
    expect(store.has).toHaveBeenCalledTimes(1);
    expect(await service.run(at('2027-01-05T00:17:00Z'))).toBe(1);
    expect(store.put).toHaveBeenCalledTimes(2);
    expect(checkIn).toHaveBeenCalledTimes(2);
  });

  it('finds the backup of the day after a restart, and checks in for it', async () => {
    const { service, store, source, checkIn } = setup();
    store.has.mockResolvedValue(true);
    expect(await service.run(at('2027-01-04T09:17:00Z'))).toBe(0);
    expect(source.run).not.toHaveBeenCalled();
    expect(checkIn).toHaveBeenCalledTimes(1);
  });

  it('counts nothing when another instance was faster', async () => {
    const { service, store, checkIn } = setup();
    store.put.mockResolvedValue('exists');
    expect(await service.run(at('2027-01-04T00:17:00Z'))).toBe(0);
    expect(checkIn).toHaveBeenCalledTimes(1);
  });

  it('shares one run between sweeps at the same time', async () => {
    const { service, store } = setup();
    const now = at('2027-01-04T00:17:00Z');
    expect(await Promise.all([service.run(now), service.run(now)])).toEqual([1, 1]);
    expect(store.put).toHaveBeenCalledTimes(1);
  });

  it('tries again an hour after a failure, without a check-in or a file left behind', async () => {
    const { service, store, checkIn } = setup();
    let left = '';
    store.put.mockImplementationOnce(async (_name, file) => {
      left = file.path;
      throw new Error('storage down');
    });
    await expect(service.run(at('2027-01-04T00:17:00Z'))).rejects.toThrow('storage down');
    expect(checkIn).not.toHaveBeenCalled();
    expect(left).not.toBe('');
    expect(existsSync(left)).toBe(false);
    expect(await service.run(at('2027-01-04T01:17:00Z'))).toBe(1);
    expect(checkIn).toHaveBeenCalledTimes(1);
  });

  it('stores nothing when the database could not be read completely', async () => {
    const { service, store, source } = setup();
    source.run.mockRejectedValueOnce(new Error('The backup would miss rows of: employee'));
    await expect(service.run(at('2027-01-04T00:17:00Z'))).rejects.toThrow(/would miss rows/);
    expect(store.put).not.toHaveBeenCalled();
  });

  it('does nothing while it is off, and says so in production only', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const off = setup(testEnv());
    expect(await off.service.run(at('2027-01-04T00:17:00Z'))).toBe(0);
    expect(off.source.run).not.toHaveBeenCalled();
    expect(off.checkIn).not.toHaveBeenCalled();
    off.service.onApplicationBootstrap();
    expect(warn).not.toHaveBeenCalled();
    setup({ ...testEnv(), IS_PRODUCTION: true }).service.onApplicationBootstrap();
    expect(warn).toHaveBeenCalledTimes(1);
    setup({ ...testEnv(BACKUP), IS_PRODUCTION: true }).service.onApplicationBootstrap();
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
