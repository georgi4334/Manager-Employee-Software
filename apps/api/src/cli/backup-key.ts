import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { generateIdentity, identityToRecipient } from 'age-encryption';
import { isInRepository, typedPath } from './paths.js';

const USAGE = 'Usage: pnpm --filter @intime/api backup:keygen --out <new file outside the project>';

/**
 * Makes the key pair for the backups (docs/adr/0048-backups-and-error-alerts.md). The private key goes to the file only,
 * never to the screen; the public one is printed for the server.
 */
async function main(): Promise<void> {
  const { values } = parseArgs({ options: { out: { type: 'string' } } });
  if (!values.out) {
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }
  const file = typedPath(values.out);
  if (isInRepository(file)) {
    throw new Error('Choose a folder outside the project: a key must never be committed.');
  }
  const identity = await generateIdentity();
  const recipient = await identityToRecipient(identity);
  const text = [
    `# InTime backup key, created ${new Date().toISOString().slice(0, 10)}`,
    '# PRIVATE: opens every backup. Keep it offline in two places; without it the backups are worthless.',
    identity,
    '',
  ].join('\n');
  // `wx`: never over an existing file, which could be the key of the backups there are.
  await writeFile(file, text, { flag: 'wx', mode: 0o600 });
  console.log(`Private key: ${file}\nKeep it in a password manager and one other safe place.\n`);
  console.log(`Public key, the value of BACKUP_AGE_RECIPIENT on the server:\n\n${recipient}`);
}

main().catch((error: unknown) => {
  const exists = (error as { code?: unknown } | null)?.code === 'EEXIST';
  console.error(
    exists
      ? 'That file exists. Choose another name: an old key may still be needed for older backups.'
      : error instanceof Error
        ? error.message
        : error,
  );
  process.exitCode = 1;
});
