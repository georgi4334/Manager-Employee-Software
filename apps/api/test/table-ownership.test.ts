import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { MODULES } from '../eslint/modules.mjs';
import { TABLES } from '../eslint/tables.mjs';
import {
  schemaTables,
  sourceFiles,
  tableAccesses,
  type TableAccess,
} from './support/table-access.js';

const root = path.resolve(import.meta.dirname, '..');
const modulesDir = path.join(root, 'src/modules');
const tables = schemaTables(path.join(root, 'prisma/schema.prisma'));
const tableNames = new Set(tables.values());

/** Every table access of every module, by module folder. */
function accessesByModule(): Map<string, TableAccess[]> {
  const byModule = new Map<string, TableAccess[]>();
  for (const file of sourceFiles(modulesDir)) {
    const name = path.relative(modulesDir, file).split(path.sep)[0] ?? '';
    const list = byModule.get(name) ?? [];
    list.push(...tableAccesses(path.relative(root, file).replaceAll(path.sep, '/'), tables, file));
    byModule.set(name, list);
  }
  return byModule;
}

describe('table ownership (docs/adr/0047-module-boundaries.md)', () => {
  const accesses = accessesByModule();

  it('has an entry for exactly the modules of the module map', () => {
    expect(Object.keys(TABLES).sort()).toEqual(Object.keys(MODULES).sort());
  });

  it('gives every table of the schema exactly one owner, and names only real tables', () => {
    const owners = new Map<string, string[]>();
    const problems: string[] = [];
    for (const [name, entry] of Object.entries(TABLES)) {
      for (const table of entry.owns) owners.set(table, [...(owners.get(table) ?? []), name]);
      for (const table of [...entry.owns, ...entry.reads, ...entry.writes]) {
        if (!tableNames.has(table)) problems.push(`${name}: unknown table ${table}`);
      }
      for (const table of [...entry.reads, ...entry.writes]) {
        if (entry.owns.includes(table)) problems.push(`${name}: ${table} is its own table`);
      }
      for (const table of entry.reads) {
        if (entry.writes.includes(table)) problems.push(`${name}: ${table} in reads and writes`);
      }
    }
    for (const table of tableNames) {
      const list = owners.get(table) ?? [];
      if (list.length !== 1) problems.push(`${table}: owned by [${list.join(', ')}]`);
    }
    expect(problems).toEqual([]);
  });

  it("lets a module touch another module's table only as declared", () => {
    const problems: string[] = [];
    for (const [name, list] of accesses) {
      const entry = TABLES[name];
      if (!entry) {
        problems.push(`${name}: not in the table map`);
        continue;
      }
      for (const access of list) {
        if (entry.owns.includes(access.table)) continue;
        if (access.kind === 'write' && !entry.writes.includes(access.table)) {
          problems.push(`${name} writes ${access.table} (${access.at}): add it to its writes`);
        }
        if (
          access.kind === 'read' &&
          !entry.reads.includes(access.table) &&
          !entry.writes.includes(access.table)
        ) {
          problems.push(`${name} reads ${access.table} (${access.at}): add it to its reads`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('declares nothing that the code does not do', () => {
    const problems: string[] = [];
    for (const [name, entry] of Object.entries(TABLES)) {
      const list = accesses.get(name) ?? [];
      for (const table of entry.reads) {
        if (!list.some((a) => a.table === table)) problems.push(`${name}: unused read ${table}`);
      }
      for (const table of entry.writes) {
        if (!list.some((a) => a.table === table && a.kind === 'write')) {
          problems.push(
            `${name}: unused write ${table}${list.some((a) => a.table === table) ? ' (only read: move it to reads)' : ''}`,
          );
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

describe('the table access scanner', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'intime-tables-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const scan = (code: string) => {
    const file = path.join(dir, 'sample.ts');
    writeFileSync(file, code);
    return tableAccesses('sample.ts', tables, file).map((a) => `${a.kind} ${a.table}`);
  };

  it('sees Prisma delegate calls on any client, as reads or writes', () => {
    expect(
      scan(`
        await tx.leaveRequest.findMany({});
        await this.system.tenant.findUnique({});
        await tx.employee.updateMany({});
        await client.outboxEvent.createMany({ data: [] });
      `),
    ).toEqual(['read leave_request', 'read tenant', 'write employee', 'write outbox_event']);
  });

  it('ignores services that share a name with a table, and unknown names', () => {
    expect(
      scan(`
        await this.feedback.create(actor, body);
        await tx.notATable.findMany({});
        await tx.employee.someHelper();
      `),
    ).toEqual([]);
  });

  it('reads table names from raw SQL, also Unsafe calls and Prisma.sql fragments', () => {
    expect(
      scan(`
        await tx.$queryRaw\`SELECT d.day FROM leave_request_day d JOIN employee e ON e.id = d.employee_id
          WHERE e.id = \${id} FOR UPDATE\`;
        await tx.$executeRaw\`UPDATE checklist SET status = 'open'\`;
        await tx.$executeRawUnsafe('DELETE FROM outbox_event WHERE tenant_id = $1', id);
        const part = Prisma.sql\`INSERT INTO "audit_log" (id) VALUES (1)\`;
        await tx.$queryRaw\`SELECT pg_advisory_xact_lock(hashtext(\${key}))\`;
      `),
    ).toEqual([
      'read leave_request_day',
      'read employee',
      'write checklist',
      'write outbox_event',
      'write audit_log',
    ]);
  });
});
