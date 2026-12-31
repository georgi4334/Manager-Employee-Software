import pg from 'pg';

/**
 * The reason, fit for the pipeline's log, which everybody can read: the code and the names of things, never PostgreSQL's
 * own text, which may quote a row. Only the texts of class 42 (unknown table, syntax) are made of the migration alone.
 */
export function describeDatabaseError(error: unknown): string {
  if (!(error instanceof pg.DatabaseError) || !error.code) {
    // Of a lost connection only the code (ECONNREFUSED): its text names the server.
    const code = error instanceof Error && 'code' in error ? String(error.code) : '';
    return /^E[A-Z_]+$/.test(code) ? code : 'unknown';
  }
  if (error.code === '55P03') return '55P03, a table was busy for too long';
  const { code, table, column, constraint } = error;
  const names = Object.entries({ table, column, constraint })
    .filter(([, name]) => name)
    .map(([kind, name]) => `, ${kind} ${name}`);
  return code + (code.startsWith('42') ? `, ${error.message}` : names.join(''));
}

/**
 * Why a migration failed: Prisma says only "current transaction is aborted" (docs/adr/0050-safer-releases.md). It runs
 * the file once more and takes everything back, so nothing changes.
 */
export async function whyItFails(client: pg.Client, sql: string): Promise<string> {
  const text = sql.trimEnd();
  if (!text.endsWith('\nCOMMIT;'))
    return 'it has no transaction, so it cannot be tried without changing something';
  try {
    await client.query(`${text.slice(0, -'COMMIT;'.length)}ROLLBACK;`);
    return 'it works now, so a table was probably busy for too long';
  } catch (error) {
    return describeDatabaseError(error);
  } finally {
    await client.query('ROLLBACK');
  }
}

/** The migration that stops this and every later release, if there is one. */
export async function failedMigration(client: pg.Client): Promise<string | null> {
  const { rows } = await client.query<{ migration_name: string }>(
    `SELECT migration_name FROM public._prisma_migrations
      WHERE finished_at IS NULL AND rolled_back_at IS NULL ORDER BY started_at DESC LIMIT 1`,
  );
  return rows[0]?.migration_name ?? null;
}
