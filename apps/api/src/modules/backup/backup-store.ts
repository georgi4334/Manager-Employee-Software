import { openAsBlob } from 'node:fs';
import { AwsV4Signer } from 'aws4fetch';
import type { BackupSettings } from '../../config/backup-settings.js';
import type { PackedFile } from './backup-file.js';

/** The configured store, or `null` while backups are off. */
export const BACKUP_STORE = Symbol('BACKUP_STORE');

const LOOK_TIMEOUT_MS = 15_000;
const UPLOAD_TIMEOUT_MS = 10 * 60_000;

/** Carries the status (and the storage's own error word) as a code, which an error alert may show. */
export class BackupStoreError extends Error {
  readonly code: string;

  constructor(action: string, status: number, reason?: string) {
    super(`The backup storage refused to ${action}: HTTP ${status}${reason ? ` ${reason}` : ''}`);
    this.name = 'BackupStoreError';
    this.code = `HTTP_${status}`;
  }
}

/** The bucket: S3 requests signed by hand, so the API needs no storage SDK. */
export class BackupStore {
  constructor(
    private readonly settings: BackupSettings,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async has(name: string): Promise<boolean> {
    const response = await this.request('HEAD', name, {}, LOOK_TIMEOUT_MS);
    if (response.ok) return true;
    if (response.status === 404) return false;
    throw new BackupStoreError('look for a backup', response.status);
  }

  /** `exists`: somebody else stored it first; a stored backup is never replaced. */
  async put(name: string, file: PackedFile): Promise<'stored' | 'exists'> {
    const headers = {
      'content-type': 'application/octet-stream',
      'if-none-match': '*',
      // The storage compares it with what arrived.
      'x-amz-content-sha256': file.sha256,
    };
    const body = await openAsBlob(file.path);
    const response = await this.request('PUT', name, headers, UPLOAD_TIMEOUT_MS, body);
    if (response.ok) {
      await response.body?.cancel();
      return 'stored';
    }
    const reason = /<Code>(\w{1,60})<\/Code>/.exec(await response.text())?.[1];
    // 412: it is there. 409: it is locked, or being written right now; only a look tells.
    if ((response.status === 412 || response.status === 409) && (await this.has(name))) {
      return 'exists';
    }
    throw new BackupStoreError('store the backup', response.status, reason);
  }

  private async request(
    method: string,
    name: string,
    headers: Record<string, string>,
    timeoutMs: number,
    body?: Blob,
  ): Promise<Response> {
    const { endpoint, bucket, region, accessKeyId, secretAccessKey } = this.settings;
    const signed = await new AwsV4Signer({
      method,
      url: `${endpoint}/${bucket}/${name}`,
      headers,
      accessKeyId,
      secretAccessKey,
      service: 's3',
      region,
    }).sign();
    return this.fetchImpl(signed.url, {
      method,
      headers: signed.headers,
      body,
      // The signature is for this address only.
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
  }
}
