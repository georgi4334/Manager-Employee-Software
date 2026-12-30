import { Encrypter } from 'age-encryption';

/** Where the encrypted backups go (docs/adr/0048-backups-and-error-alerts.md). */
export interface BackupSettings {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** The public age key; the private one never reaches the server. */
  recipient: string;
}

/** What is wrong with the storage address, or `null`. */
export function backupEndpointProblem(value: string, isProduction: boolean): string | null {
  if (!URL.canParse(value))
    return 'must be the https:// address of the storage, without the bucket';
  const url = new URL(value);
  // Plain http only for a storage on the developer's own machine.
  const local = !isProduction && url.protocol === 'http:' && url.hostname === 'localhost';
  if ((url.protocol !== 'https:' && !local) || url.username || url.search) {
    return 'must be the https:// address of the storage, without the bucket';
  }
  if (url.pathname !== '/') return 'must not contain the bucket: set it in BACKUP_S3_BUCKET';
  if (
    url.hostname.endsWith('.r2.cloudflarestorage.com') &&
    !url.hostname.endsWith('.eu.r2.cloudflarestorage.com')
  ) {
    return 'must be the EU address (https://<account>.eu.r2.cloudflarestorage.com)';
  }
  return null;
}

/** What is wrong with the public key, or `null`. Never repeats the value: it could be the private key. */
export function ageRecipientProblem(value: string): string | null {
  if (/^\s*AGE-SECRET-KEY/i.test(value)) {
    return 'is the private key: keep that one offline and set the public one (age1...)';
  }
  try {
    new Encrypter().addRecipient(value);
    return null;
  } catch {
    return 'must be a public age key (age1...), from backup:keygen';
  }
}
