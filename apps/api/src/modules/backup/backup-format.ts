import { z } from 'zod';

/**
 * The lines of a backup (docs/adr/0048-backups-and-error-alerts.md), one JSON value each. Rows are objects and
 * everything else is an array, so a row can never be mistaken for a marker:
 *
 *   ["intime-backup",{version,createdAt,release,tables,leftOut}]
 *   ["table","employee"]
 *   {"id":"…",…}            one line per row, exactly as Postgres wrote it
 *   ["end",{rows}]
 */
const FORMAT = 'intime-backup';
const VERSION = 1;

/**
 * Sign-ins, one-time links and calendar links: a restored backup must not sign anybody in, and must not bring an address
 * back that somebody ended.
 */
export const LEFT_OUT_TABLES: readonly string[] = [
  'auth_token',
  'calendar_link',
  'refresh_token',
  'session',
];

/** Prisma's own list of migrations: the restored database has its own. */
export const MIGRATIONS_TABLE = '_prisma_migrations';

/** Table → its columns in order, each as name and type. */
export type TableColumns = Record<string, [name: string, type: string][]>;

const headerSchema = z.object({
  version: z.literal(VERSION, { error: 'was written by another version of the backup' }),
  createdAt: z.iso.datetime(),
  release: z.string().nullable(),
  tables: z.record(z.string(), z.array(z.tuple([z.string(), z.string()]))),
  leftOut: z.array(z.string()),
});
export type BackupHeader = Omit<z.output<typeof headerSchema>, 'version'>;

const endSchema = z.object({ rows: z.record(z.string(), z.number().int().min(0)) });

export class BackupFileError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'BackupFileError';
  }
}

export const headerLine = (header: BackupHeader): string =>
  JSON.stringify([FORMAT, { version: VERSION, ...header }]);
export const tableLine = (table: string): string => JSON.stringify(['table', table]);
export const endLine = (rows: Record<string, number>): string => JSON.stringify(['end', { rows }]);

export type BackupPart =
  | { kind: 'header'; header: BackupHeader }
  /** Rows of one table; a table may come in several parts, an empty one in none. */
  | { kind: 'rows'; table: string; rows: string[] }
  | { kind: 'end'; rows: Record<string, number> };

function marker(line: string): [string, unknown] {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    throw new BackupFileError('The file is damaged: a line is not JSON');
  }
  if (!Array.isArray(value) || value.length !== 2 || typeof value[0] !== 'string') {
    throw new BackupFileError('This is not an InTime backup');
  }
  return [value[0], value[1]];
}

/**
 * Reads a backup part by part and checks it on the way: header first, every table of the header once, as many rows as
 * the end record says, nothing after it. A file that stops early has no end record and fails.
 */
export async function* readBackup(
  lines: AsyncIterable<string>,
  { maxRows = 500, maxChars = 1_000_000 } = {},
): AsyncGenerator<BackupPart, void> {
  let header: BackupHeader | undefined;
  let table: string | undefined;
  let ended = false;
  const counts: Record<string, number> = {};
  let rows: string[] = [];
  let chars = 0;
  const takeRows = (): BackupPart[] => {
    if (!table || rows.length === 0) return [];
    const part: BackupPart = { kind: 'rows', table, rows };
    rows = [];
    chars = 0;
    return [part];
  };

  for await (const line of lines) {
    if (ended) throw new BackupFileError('The file goes on after its end record');
    if (line.startsWith('{')) {
      if (!table) throw new BackupFileError('The file has rows before the first table');
      rows.push(line);
      chars += line.length;
      counts[table]! += 1;
      if (rows.length >= maxRows || chars >= maxChars) yield* takeRows();
      continue;
    }
    const [kind, value] = marker(line);
    if (!header) {
      if (kind !== FORMAT) throw new BackupFileError('This is not an InTime backup');
      const parsed = headerSchema.safeParse(value);
      if (!parsed.success) {
        const issue = parsed.error.issues[0]!;
        throw new BackupFileError(
          `The header is not usable: ${issue.path.join('.')} ${issue.message}`,
        );
      }
      const { version: _version, ...rest } = parsed.data;
      header = rest;
      yield { kind: 'header', header };
    } else if (kind === 'table') {
      yield* takeRows();
      if (typeof value !== 'string' || !Object.hasOwn(header.tables, value)) {
        throw new BackupFileError('The file has a table that its header does not name');
      }
      if (Object.hasOwn(counts, value)) throw new BackupFileError(`${value} is in the file twice`);
      table = value;
      counts[value] = 0;
    } else if (kind === 'end') {
      yield* takeRows();
      const expected = endSchema.safeParse(value);
      if (!expected.success) throw new BackupFileError('The end record is not usable');
      for (const name of Object.keys(header.tables)) {
        if (counts[name] === undefined || counts[name] !== expected.data.rows[name]) {
          throw new BackupFileError(`The file does not hold all rows of ${name}`);
        }
      }
      ended = true;
      yield { kind: 'end', rows: counts };
    } else {
      throw new BackupFileError('The file is damaged: unknown marker');
    }
  }
  if (!ended) throw new BackupFileError('The file stops early: its end record is missing');
}
