import type { Client } from 'pg';
import { unpackLines } from './backup-file.js';
import {
  BackupFileError,
  MIGRATIONS_TABLE,
  readBackup,
  type BackupHeader,
  type TableColumns,
} from './backup-format.js';

export interface BackupSummary {
  header: BackupHeader;
  rows: Record<string, number>;
}

/** The database is not one this backup can go into. Nothing was changed. */
export class RestoreRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RestoreRefusedError';
  }
}

const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`;
const table = (name: string) => `public.${quoted(name)}`;

/** The private key in the text of a key file (age-keygen writes comments around it). */
export function identityIn(keyFile: string): string {
  const keys = keyFile
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('AGE-SECRET-KEY-'));
  if (keys.length !== 1) {
    throw new BackupFileError('The key file must hold exactly one AGE-SECRET-KEY-… line');
  }
  return keys[0]!;
}

/** Decrypts and reads a backup to its end without a database: the monthly proof that it can be opened. */
export async function checkBackup(path: string, identity: string): Promise<BackupSummary> {
  let header: BackupHeader | undefined;
  for await (const part of readBackup(unpackLines(path, identity))) {
    if (part.kind === 'header') header = part.header;
    if (part.kind === 'end') return { header: header!, rows: part.rows };
  }
  throw new BackupFileError('The file stops early');
}

interface TargetTable {
  name: string;
  forced: boolean;
  columns: string;
  foreignKeys: string[] | null;
  triggers: string[] | null;
}

const TARGET = `
  SELECT c.relname::text AS name, c.relforcerowsecurity AS forced,
    (SELECT json_agg(json_build_array(a.attname, format_type(a.atttypid, a.atttypmod)) ORDER BY a.attnum)
       FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped)::text AS columns,
    (SELECT array_agg(k.conname::text) FROM pg_constraint k
       WHERE k.conrelid = c.oid AND k.contype = 'f' AND NOT k.condeferrable) AS "foreignKeys",
    (SELECT array_agg(t.tgname::text) FROM pg_trigger t
       WHERE t.tgrelid = c.oid AND NOT t.tgisinternal AND t.tgenabled = 'O') AS triggers
  FROM pg_class c
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND NOT c.relispartition
  ORDER BY c.relname`;

/** Where the file and the database differ in tables or columns (their order does not matter). */
function differences(header: BackupHeader, target: TargetTable[]): string[] {
  const shape = (columns: TableColumns[string]) =>
    columns
      .map(([name, type]) => `${name} ${type}`)
      .sort()
      .join(', ');
  const problems: string[] = [];
  const found = new Map(target.map((t) => [t.name, t]));
  for (const [name, columns] of Object.entries(header.tables)) {
    const there = found.get(name);
    if (!there) problems.push(`${name} is missing in the database`);
    else if (shape(columns) !== shape(JSON.parse(there.columns) as TableColumns[string])) {
      problems.push(`${name} has other columns`);
    }
  }
  for (const { name } of target) {
    if (!Object.hasOwn(header.tables, name) && !header.leftOut.includes(name)) {
      problems.push(`${name} is not in the backup`);
    }
  }
  return problems;
}

/**
 * Fills an empty, migrated database from a backup (docs/adr/0048-backups-and-error-alerts.md). `client` is connected as
 * the owner of the tables. Everything happens in one transaction: it either works completely, with every foreign key
 * and row count checked, or the database stays as it was.
 */
export async function restoreBackup(
  client: Client,
  path: string,
  identity: string,
): Promise<BackupSummary> {
  await client.query('BEGIN');
  try {
    await client.query("SET LOCAL lock_timeout = '15s'");
    await client.query('SET LOCAL statement_timeout = 0');
    const target = (await client.query<TargetTable>(TARGET)).rows.filter(
      ({ name }) => name !== MIGRATIONS_TABLE,
    );
    let summary: BackupSummary | undefined;
    let header: BackupHeader | undefined;
    for await (const part of readBackup(unpackLines(path, identity))) {
      if (part.kind === 'header') {
        header = part.header;
        await prepare(client, header, target);
      } else if (part.kind === 'rows') {
        const columns = header!.tables[part.table]!.map(([name]) => quoted(name)).join(', ');
        const { rowCount } = await client.query(
          `INSERT INTO ${table(part.table)} (${columns})
             SELECT ${columns} FROM jsonb_populate_recordset(NULL::${table(part.table)}, $1::jsonb)`,
          [`[${part.rows.join(',')}]`],
        );
        if (rowCount !== part.rows.length) {
          throw new Error(`${part.table} took ${rowCount} of ${part.rows.length} rows`);
        }
      } else {
        summary = { header: header!, rows: part.rows };
      }
    }
    await finish(client, target);
    await client.query('COMMIT');
    return summary!;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  }
}

/** Checks that the backup fits and the database is empty, then lets rows in whatever their order. */
async function prepare(client: Client, header: BackupHeader, target: TargetTable[]): Promise<void> {
  const problems = differences(header, target);
  if (problems.length > 0) {
    throw new RestoreRefusedError(
      `The database does not have the tables of this backup (made ${header.createdAt}, release ${header.release ?? 'unknown'}): ` +
        `${problems.slice(0, 5).join('; ')}${problems.length > 5 ? `; and ${problems.length - 5} more` : ''}. ` +
        'Migrate an empty database with that release first.',
    );
  }
  // First of all: while Row Level Security binds the owner too, a full table looks empty.
  for (const { name, forced } of target) {
    if (forced) await client.query(`ALTER TABLE ${table(name)} NO FORCE ROW LEVEL SECURITY`);
  }
  for (const { name } of target) {
    const { rows } = await client.query<{ filled: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM ${table(name)}) AS filled`,
    );
    if (rows[0]!.filled) {
      throw new RestoreRefusedError(`The database is not empty: ${name} has rows`);
    }
  }
  for (const { name, foreignKeys, triggers } of target) {
    for (const key of foreignKeys ?? []) {
      await client.query(
        `ALTER TABLE ${table(name)} ALTER CONSTRAINT ${quoted(key)} DEFERRABLE INITIALLY DEFERRED`,
      );
    }
    for (const trigger of triggers ?? []) {
      await client.query(`ALTER TABLE ${table(name)} DISABLE TRIGGER ${quoted(trigger)}`);
    }
  }
}

/** Checks every foreign key now, then puts back what `prepare` changed. */
async function finish(client: Client, target: TargetTable[]): Promise<void> {
  await client.query('SET CONSTRAINTS ALL IMMEDIATE');
  for (const { name, forced, foreignKeys, triggers } of target) {
    for (const key of foreignKeys ?? []) {
      await client.query(
        `ALTER TABLE ${table(name)} ALTER CONSTRAINT ${quoted(key)} NOT DEFERRABLE`,
      );
    }
    for (const trigger of triggers ?? []) {
      await client.query(`ALTER TABLE ${table(name)} ENABLE TRIGGER ${quoted(trigger)}`);
    }
    if (forced) await client.query(`ALTER TABLE ${table(name)} FORCE ROW LEVEL SECURITY`);
  }
}
