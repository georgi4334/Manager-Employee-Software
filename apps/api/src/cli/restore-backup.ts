import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import pg from 'pg';
import {
  checkBackup,
  identityIn,
  restoreBackup,
  type BackupSummary,
} from '../modules/backup/backup-restore.js';
import { typedPath } from './paths.js';

const USAGE = `Usage: pnpm --filter @intime/api backup:restore --file <backup> --key <key file> [--check]
  --check   only decrypt and verify the file; needs no database
Without --check, RESTORE_DATABASE_URL must be the owner's address of an EMPTY, migrated database.
Steps: docs/deployment.md, "Restore a backup".`;

function describe({ header, rows }: BackupSummary): string {
  const total = Object.values(rows).reduce((sum, count) => sum + count, 0);
  return `made ${header.createdAt}, release ${header.release ?? 'unknown'}, ${total} rows in ${Object.keys(rows).length} tables (${rows['tenant'] ?? 0} workspaces)`;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      file: { type: 'string' },
      key: { type: 'string' },
      check: { type: 'boolean', default: false },
    },
  });
  const url = process.env.RESTORE_DATABASE_URL;
  if (!values.file || !values.key || (!values.check && !url)) {
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }
  const file = typedPath(values.file);
  const identity = identityIn(await readFile(typedPath(values.key), 'utf8'));
  if (values.check) {
    console.log(`The backup is complete: ${describe(await checkBackup(file, identity))}.`);
    return;
  }

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    console.log(`Restored: ${describe(await restoreBackup(client, file, identity))}.`);
    console.log(
      'Next: pnpm --filter @intime/api roles:sync, then repeat erasures made since the backup.',
    );
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
