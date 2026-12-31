import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { describeDatabaseError, failedMigration, whyItFails } from './migration-failure.js';

/**
 * `prisma migrate deploy` for the pipeline (docs/adr/0050-safer-releases.md). Everybody can read the pipeline's log, and
 * Prisma's own output may name the database server or quote a row, so only harmless lines are passed on.
 */
const HARMLESS =
  /^(?:\d+ migrations? found|Applying migration|No pending migrations|All migrations)/;
const RUNBOOK = 'Next steps: docs/deployment.md, "A migration failed".';

async function explain(url: string, output: string): Promise<string> {
  const client = new pg.Client({ connectionString: url });
  try {
    await client.connect();
    const name = await failedMigration(client);
    if (!name)
      return `Prisma stopped with ${/\bP\d{4}\b/.exec(output)?.[0] ?? 'an unknown error'}.`;
    const file = path.resolve('prisma/migrations', name, 'migration.sql');
    // Renamed or removed after it failed: the database still remembers it.
    if (!existsSync(file))
      return `Migration ${name} failed in an earlier release and is not in this one.`;
    return `Migration ${name} failed: ${await whyItFails(client, readFileSync(file, 'utf8'))}.`;
  } catch (error) {
    return `The database does not answer (${describeDatabaseError(error)}).`;
  } finally {
    await client.end().catch(() => undefined);
  }
}

async function main(): Promise<void> {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error('MIGRATION_DATABASE_URL is not set');

  // The moment to go back to if the migrations damage data (Neon: restore to a time).
  console.log(`Before the migrations: ${new Date().toISOString()}`);
  const { status, stdout, stderr } = spawnSync('pnpm exec prisma migrate deploy', {
    shell: true,
    encoding: 'utf8',
  });
  const output = `${stdout}\n${stderr}`;
  for (const line of output.split(/\r?\n/)) if (HARMLESS.test(line)) console.log(line);
  if (status === 0) return;

  console.error(await explain(url, output));
  console.error(RUNBOOK);
  process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Unknown error');
  process.exitCode = 1;
});
