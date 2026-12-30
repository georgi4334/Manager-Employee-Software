import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { SystemPrismaService } from '../../infrastructure/prisma/system-prisma.service.js';
import {
  LEFT_OUT_TABLES,
  MIGRATIONS_TABLE,
  endLine,
  headerLine,
  tableLine,
  type TableColumns,
} from './backup-format.js';

const FETCH_ROWS = 500;
const MAX_WAIT_MS = 15_000;
const TIMEOUT_MS = 10 * 60_000;

interface CatalogTable {
  name: string;
  /** Whether this role reads every row: the privilege, and no row-level policy in the way. */
  complete: boolean;
  /** `[["id","uuid"],…]` as JSON text. */
  columns: string;
}

/**
 * Every ordinary table of the public schema. Row Level Security never fails a query, it hides rows: a table is complete
 * only when it does not apply to this role or a policy lets the role see everything and none narrows it again.
 */
const CATALOG = `
  SELECT c.relname::text AS name,
    has_table_privilege(c.oid, 'SELECT') AND (
      NOT row_security_active(c.oid)
      OR (
        EXISTS (SELECT 1 FROM policies p WHERE p.polrelid = c.oid AND p.polpermissive AND p.everything)
        AND NOT EXISTS (SELECT 1 FROM policies p WHERE p.polrelid = c.oid AND NOT p.polpermissive)
      )
    ) AS complete,
    (SELECT json_agg(json_build_array(a.attname, format_type(a.atttypid, a.atttypmod)) ORDER BY a.attnum)
       FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped)::text AS columns
  FROM pg_class c
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND NOT c.relispartition
  ORDER BY c.relname`;

/** The policies for reading that concern this role. */
const POLICIES = `
  WITH policies AS (
    SELECT p.polrelid, p.polpermissive, pg_get_expr(p.polqual, p.polrelid) = 'true' AS everything
    FROM pg_policy p
    WHERE p.polcmd IN ('*', 'r')
      AND EXISTS (SELECT 1 FROM unnest(p.polroles) r WHERE r = 0 OR pg_has_role(r, 'USAGE'))
  )`;

const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`;

/**
 * Reads the whole database for a backup (docs/adr/0048-backups-and-error-alerts.md): the one place outside
 * provisioning, sign-in and jobs that uses the system connection, read only and in one consistent snapshot. The tables
 * come from the catalog, so a new one is in the next backup without anybody thinking of it.
 */
@Injectable()
export class BackupExport {
  constructor(private readonly system: SystemPrismaService) {}

  /** Hands the lines to `write` while the snapshot is open; returns what `write` made and the rows per table. */
  async run<T>(
    { now, release }: { now: Date; release: string | null },
    write: (lines: AsyncIterable<string>) => Promise<T>,
  ): Promise<{ written: T; rows: Record<string, number> }> {
    return this.system.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        await tx.$executeRawUnsafe("SET LOCAL TIME ZONE 'UTC'");
        const tables = await this.tables(tx);
        const rows: Record<string, number> = {};
        const written = await write(
          this.lines(tx, { createdAt: now.toISOString(), release, tables }, rows),
        );
        return { written, rows };
      },
      { isolationLevel: 'RepeatableRead', maxWait: MAX_WAIT_MS, timeout: TIMEOUT_MS },
    );
  }

  private async tables(tx: Prisma.TransactionClient): Promise<TableColumns> {
    const found = await tx.$queryRawUnsafe<CatalogTable[]>(`${POLICIES} ${CATALOG}`);
    const wanted = found.filter(
      ({ name }) => name !== MIGRATIONS_TABLE && !LEFT_OUT_TABLES.includes(name),
    );
    if (wanted.length === 0) throw new Error('The backup found no tables');
    const hidden = wanted.filter((table) => !table.complete).map((table) => table.name);
    if (hidden.length > 0) {
      throw new Error(`The backup would miss rows of: ${hidden.join(', ')}`);
    }
    return Object.fromEntries(
      wanted.map(({ name, columns }) => [name, JSON.parse(columns) as TableColumns[string]]),
    );
  }

  private async *lines(
    tx: Prisma.TransactionClient,
    head: { createdAt: string; release: string | null; tables: TableColumns },
    rows: Record<string, number>,
  ): AsyncGenerator<string> {
    yield headerLine({ ...head, leftOut: [...LEFT_OUT_TABLES] });
    for (const name of Object.keys(head.tables)) {
      yield tableLine(name);
      rows[name] = 0;
      // The row as Postgres writes it, never parsed here: no number or time loses precision in JavaScript.
      await tx.$executeRawUnsafe(
        `DECLARE backup_rows NO SCROLL CURSOR FOR
           SELECT to_jsonb(backup_row)::text AS line FROM public.${quoted(name)} AS backup_row`,
      );
      for (;;) {
        const batch = await tx.$queryRawUnsafe<{ line: string }[]>(
          `FETCH FORWARD ${FETCH_ROWS} FROM backup_rows`,
        );
        for (const { line } of batch) yield line;
        rows[name] += batch.length;
        if (batch.length < FETCH_ROWS) break;
      }
      await tx.$executeRawUnsafe('CLOSE backup_rows');
    }
    yield endLine(rows);
  }
}
