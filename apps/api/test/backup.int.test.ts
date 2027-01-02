import { execSync } from 'node:child_process';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { generateIdentity, identityToRecipient } from 'age-encryption';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { SystemPrismaService } from '../src/infrastructure/prisma/system-prisma.service.js';
import { BackupExport } from '../src/modules/backup/backup-export.js';
import { packLines, unpackLines } from '../src/modules/backup/backup-file.js';
import { LEFT_OUT_TABLES, readBackup } from '../src/modules/backup/backup-format.js';
import {
  RestoreRefusedError,
  checkBackup,
  restoreBackup,
} from '../src/modules/backup/backup-restore.js';
import { BACKUP_STORE } from '../src/modules/backup/backup-store.js';
import { backupName } from '../src/modules/backup/backup.service.js';
import { RemindersService } from '../src/modules/notifications/delivery/reminders.service.js';
import { DemoSeedService } from '../src/modules/tenants/demo-seed.service.js';
import { APP_ROLE, SYSTEM_ROLE, roleUrl, testDbUrls } from './db-urls.js';
import { createTestApp, testEnv } from './helpers.js';
import { PASSWORD, httpWorkspaceHelpers, type Workspace } from './support/http-workspace.js';

const base = testDbUrls()?.owner;
/** The owner of the tables in production is an ordinary role: no superuser, and bound by FORCE ROW LEVEL SECURITY. */
const OWNER = 'intime_restore_test';
const api = '/api/v1';

const inDatabase = (name: string) => {
  const url = new URL(base!);
  url.pathname = `/${url.pathname.slice(1)}_${name}`;
  return url.toString();
};
const nameOf = (url: string) => new URL(url).pathname.slice(1);

/**
 * A backup is worth what its restore is worth, so this makes one with the real job from a filled database and restores
 * it into an empty one (docs/adr/0048-backups-and-error-alerts.md). Both are databases of their own.
 */
describe.skipIf(!base)('backup and restore (real databases)', () => {
  let folder: string;
  let file: string;
  let identity: string;
  let recipient: string;
  let app: NestExpressApplication;
  let acme: Workspace;
  let oldCookies: string[];
  const credentials = () => ({
    workspace: 'acme',
    email: acme.admin.email,
    password: PASSWORD,
  });
  let admin: pg.Client;
  let source: pg.Client;
  let target: pg.Client;
  let owner: pg.Client;
  let urls: { source: string; target: string };
  const now = new Date();
  const stored = new Map<string, string>();
  /** The bucket is a folder; what is encrypted, signed and uploaded has its own tests. */
  const store = {
    has: async (name: string) => stored.has(name),
    put: async (name: string, packed: { path: string }) => {
      const copy = path.join(folder, name);
      await copyFile(packed.path, copy);
      stored.set(name, copy);
      return 'stored' as const;
    },
  };

  const envFor = (url: string) =>
    testEnv({
      DATABASE_URL: roleUrl(url, APP_ROLE),
      SYSTEM_DATABASE_URL: roleUrl(url, SYSTEM_ROLE),
      TRUST_PROXY: 'true',
      BACKUP_S3_ENDPOINT: 'https://account.eu.r2.cloudflarestorage.com',
      BACKUP_S3_BUCKET: 'backups',
      BACKUP_S3_ACCESS_KEY_ID: 'id',
      BACKUP_S3_SECRET_ACCESS_KEY: 'secret',
      BACKUP_AGE_RECIPIENT: recipient,
      RENDER_GIT_COMMIT: '4def67c',
    });
  const connect = async (url: string) => {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    return client;
  };
  const tablesOf = async (client: pg.Client) =>
    (
      await client.query<{ name: string }>(
        `SELECT relname AS name FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
           AND relname <> '_prisma_migrations' ORDER BY relname`,
      )
    ).rows.map((row) => row.name);
  /** Rows and a checksum over their Postgres text, table by table. */
  const contents = async (client: pg.Client) => {
    await client.query("SET TIME ZONE 'UTC'");
    const found: Record<string, string> = {};
    for (const name of await tablesOf(client)) {
      const { rows } = await client.query<{ sum: string }>(
        `SELECT count(*) || ' ' || md5(coalesce(string_agg(r::text, E'\\n' ORDER BY r::text), '')) AS sum
         FROM public."${name}" r`,
      );
      found[name] = rows[0]!.sum;
    }
    return found;
  };
  /** What a restore touches on the way: foreign keys, triggers and forced row security. */
  const structure = async (client: pg.Client) =>
    (
      await client.query<{ line: string }>(
        `SELECT conrelid::regclass || ' ' || conname || ' ' || condeferrable || condeferred || convalidated || ' '
             || pg_get_constraintdef(oid) AS line
           FROM pg_constraint WHERE connamespace = 'public'::regnamespace
         UNION ALL SELECT tgrelid::regclass || ' ' || tgname || ' ' || tgenabled::text FROM pg_trigger WHERE NOT tgisinternal
         UNION ALL SELECT relname || ' ' || relrowsecurity || relforcerowsecurity FROM pg_class
           WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
         ORDER BY 1`,
      )
    ).rows.map((row) => row.line);
  const isEmpty = async (client: pg.Client) =>
    Object.values(await contents(client)).every((sum) => sum.startsWith('0 '));
  /** The real backup with its lines changed, packed again. */
  const altered = async (change: (line: string) => string | null) => {
    const to = path.join(folder, `altered-${Math.random()}`);
    async function* lines() {
      for await (const line of unpackLines(file, identity)) {
        const changed = change(line);
        if (changed !== null) yield changed;
      }
    }
    await packLines(lines(), recipient, to);
    return to;
  };

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'intime-test-'));
    identity = await generateIdentity();
    recipient = await identityToRecipient(identity);
    urls = { source: inDatabase('backup_source'), target: inDatabase('backup_target') };

    admin = await connect(base!);
    for (const url of Object.values(urls)) {
      await admin.query(`DROP DATABASE IF EXISTS "${nameOf(url)}" WITH (FORCE)`);
    }
    await admin.query(`DROP ROLE IF EXISTS ${OWNER}`);
    await admin.query(
      `CREATE ROLE ${OWNER} LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD '${OWNER}'`,
    );
    await admin.query(`CREATE DATABASE "${nameOf(urls.source)}"`);
    execSync('pnpm exec prisma migrate deploy', {
      env: { ...process.env, MIGRATION_DATABASE_URL: urls.source },
      stdio: 'pipe',
    });
    await admin.query(`CREATE DATABASE "${nameOf(urls.target)}" TEMPLATE "${nameOf(urls.source)}"`);
    source = await connect(urls.source);
    target = await connect(urls.target);
    await target.query(`GRANT ALL ON SCHEMA public TO ${OWNER}`);
    for (const name of [...(await tablesOf(target)), '_prisma_migrations']) {
      await target.query(`ALTER TABLE public."${name}" OWNER TO ${OWNER}`);
    }
    owner = await connect(roleUrl(urls.target, OWNER));

    // A workspace with 13 weeks of demo data, a second one, and the values that are easy to get wrong.
    app = await createTestApp({
      env: envFor(urls.source),
      providers: [{ provide: BACKUP_STORE, useValue: store }],
    });
    const { workspace, agent } = httpWorkspaceHelpers(() => app);
    acme = await workspace('acme');
    const signIn = await agent().post(`${api}/auth/login`).send(credentials());
    oldCookies = (signIn.headers['set-cookie'] as unknown as string[]).map((c) => c.split(';')[0]!);
    // An address that another calendar reads: like a session, it must not come back with a backup.
    const link = { kind: 'google', parts: ['events'] };
    const connected = await acme.admin.agent.post(`${api}/calendar/links`).send(link);
    expect(connected.status).toBe(201);
    await workspace('globex');
    const system = app.get(SystemPrismaService);
    const tenantId = acme.tenantId;
    const people: string[] = [];
    for (let i = 0; i < 6; i++) {
      const { id } = await system.employee.create({
        data: { tenantId, firstName: `P${i}`, lastName: 'Test', managerId: people[0] ?? null },
        select: { id: true },
      });
      people.push(id);
    }
    vi.stubEnv('DATABASE_URL', urls.source);
    vi.stubEnv('SYSTEM_DATABASE_URL', urls.source);
    await app.get(DemoSeedService).seed('acme');
    vi.unstubAllEnvs();

    const [first, second] = people as [string, string];
    // Employee and department point at each other.
    const department = await system.department.create({
      data: { tenantId, name: 'R&D "Süd"\n\\ отдел 🌿', headEmployeeId: first },
      select: { id: true },
    });
    await system.employee.update({
      where: { id: first },
      data: { departmentId: department.id, birthDate: new Date('1960-02-29') },
    });
    await system.compensation.create({
      data: {
        tenantId,
        employeeId: second,
        validFrom: new Date('2020-01-01'),
        basis: 'yearly',
        amountMinor: 99_999_999_999n,
      },
    });
    await system.workSchedule.create({
      data: {
        tenantId,
        employeeId: second,
        validFrom: new Date('2020-01-01'),
        minutes: [480, 0, 450, 0, 0, 0, 960],
      },
    });
    const goal = await system.goal.findFirstOrThrow({ where: { tenantId }, select: { id: true } });
    await system.keyResult.create({
      data: {
        tenantId,
        goalId: goal.id,
        title: 'x',
        targetValue: '999999999.99',
        currentValue: '0.10',
      },
    });
    await system.calendarEvent.create({
      data: {
        tenantId,
        scope: 'personal',
        ownerEmployeeId: first,
        title: "O'Brien; DROP TABLE employee; --",
        allDay: true,
        startDate: new Date('2027-01-04'),
        endDate: new Date('2027-01-04'),
        recurrenceFreq: 'weekly',
        recurrenceWeekdays: [1, 5],
      },
    });
    await system.dashboardLayout.create({
      data: { tenantId, widgets: ['a,b', '"c"', '{d}'], widgetSpans: [1, 2, 4] },
    });
    await source.query(
      `INSERT INTO audit_log (id, tenant_id, action, entity, before, after, created_at)
       VALUES (gen_random_uuid(), $1, 'x', 'y', NULL,
         '{"n": 12345678901234567890.123456789, "list": [null, [], {}], "text": "\\n"}', '2027-03-28T01:30:00.123456+01')`,
      [tenantId],
    );
    // More than two pages of the cursor, so the paging is covered.
    await source.query(
      `INSERT INTO audit_log (id, tenant_id, action, entity, after)
       SELECT gen_random_uuid(), $1, 'many', 'y', jsonb_build_object('n', n) FROM generate_series(1, 1200) n`,
      [tenantId],
    );
  }, 180_000);

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    await app?.close();
    for (const client of [source, target, owner]) await client?.end();
    for (const url of Object.values(urls ?? {})) {
      await admin?.query(`DROP DATABASE IF EXISTS "${nameOf(url)}" WITH (FORCE)`);
    }
    await admin?.query(`DROP ROLE IF EXISTS ${OWNER}`);
    await admin?.end();
    if (folder) await rm(folder, { recursive: true, force: true });
  }, 60_000);

  it('makes one backup a day in the sweep, with every table in it', async () => {
    expect(await app.get(RemindersService).run(now)).toMatchObject({ backups: 1 });
    expect(await app.get(RemindersService).run(now)).toMatchObject({ backups: 0 });
    file = stored.get(backupName(now, 'test'))!;

    const { header, rows } = await checkBackup(file, identity);
    expect(header).toMatchObject({ createdAt: now.toISOString(), release: '4def67c' });
    const everything = await tablesOf(source);
    expect([...Object.keys(header.tables), ...header.leftOut].sort()).toEqual(everything);
    expect(header.leftOut).toEqual(LEFT_OUT_TABLES);
    expect(rows['tenant']).toBe(2);
    expect(rows['audit_log']).toBeGreaterThan(1200);

    // Every kind of column there is has a value somewhere, so the restore below proves each of them.
    const kind = (type: string) => type.replace(/\(.*?\)/, '');
    const missing = new Set(
      Object.values(header.tables).flatMap((columns) => columns.map(([, type]) => kind(type))),
    );
    expect(missing.size).toBeGreaterThan(8);
    for (const [name, columns] of Object.entries(header.tables)) {
      if (rows[name] === 0) continue;
      for (const [column, type] of columns) {
        if (!missing.has(kind(type))) continue;
        const found = await source.query(
          `SELECT 1 FROM public."${name}" WHERE "${column}" IS NOT NULL LIMIT 1`,
        );
        if (found.rowCount) missing.delete(kind(type));
      }
    }
    expect([...missing]).toEqual([]);
  }, 60_000);

  it('covers a schema that a restore can rebuild completely', async () => {
    // A sequence, identity or generated column would need its own handling in the restore (ADR 0048).
    const { rows } = await source.query(
      `SELECT c.relname FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'S'
       UNION ALL SELECT a.attrelid::regclass || '.' || a.attname FROM pg_attribute a
         JOIN pg_class c ON c.oid = a.attrelid AND c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
         WHERE a.attnum > 0 AND (a.attidentity <> '' OR a.attgenerated <> '')`,
    );
    expect(rows).toEqual([]);
  });

  it('is one moment: what is written meanwhile is not in it', async () => {
    const counts: number[] = [];
    await app.get(BackupExport).run({ now, release: null }, async (lines) => {
      for await (const part of readBackup(lines)) {
        if (part.kind === 'header') {
          await source.query(
            `INSERT INTO audit_log (id, tenant_id, action, entity) VALUES (gen_random_uuid(), $1, 'late', 'y')`,
            [acme.tenantId],
          );
        }
        if (part.kind === 'end') counts.push(part.rows['audit_log']!);
      }
    });
    const { rows } = await source.query<{ n: number }>('SELECT count(*)::int AS n FROM audit_log');
    expect(counts).toEqual([rows[0]!.n - 1]);
    await source.query("DELETE FROM audit_log WHERE action = 'late'");
  });

  it('refuses to run when it could not see every row', async () => {
    const run = () => app.get(BackupExport).run({ now, release: null }, async () => undefined);
    await source.query('CREATE TABLE backup_probe (id int)');
    try {
      await expect(run()).resolves.toBeDefined();
      await source.query('ALTER TABLE backup_probe ENABLE ROW LEVEL SECURITY');
      await expect(run()).rejects.toThrow(/would miss rows of: backup_probe/);
      await source.query(`CREATE POLICY part ON backup_probe TO ${SYSTEM_ROLE} USING (id > 0)`);
      await expect(run()).rejects.toThrow(/would miss rows of: backup_probe/);
      await source.query(`CREATE POLICY everything ON backup_probe TO ${SYSTEM_ROLE} USING (true)`);
      await expect(run()).resolves.toBeDefined();
      await source.query('CREATE POLICY narrow ON backup_probe AS RESTRICTIVE USING (id > 0)');
      await expect(run()).rejects.toThrow(/would miss rows of: backup_probe/);
      await source.query('ALTER TABLE backup_probe DISABLE ROW LEVEL SECURITY');
      await source.query(`REVOKE ALL ON backup_probe FROM ${SYSTEM_ROLE}`);
      await expect(run()).rejects.toThrow(/would miss rows of: backup_probe/);
    } finally {
      await source.query('DROP TABLE backup_probe');
    }
  });

  describe('a restore that cannot work changes nothing', () => {
    let before: string[];
    beforeAll(async () => {
      before = await structure(target);
    });
    afterEach(async () => {
      expect(await isEmpty(target)).toBe(true);
      expect(await structure(target)).toEqual(before);
    });

    it('with the wrong key', async () => {
      await expect(restoreBackup(owner, file, await generateIdentity())).rejects.toThrow(
        /key does not open/,
      );
    });

    it('with a file that stops early', async () => {
      const cut = await altered((line) => (line.startsWith('["end"') ? null : line));
      await expect(restoreBackup(owner, cut, identity)).rejects.toThrow(/stops early/);
    });

    it('with a record whose parent is missing', async () => {
      let removed = false;
      const broken = await altered((line) => {
        if (!removed && line.startsWith('{') && line.includes('"P0"')) {
          removed = true;
          return null;
        }
        if (!line.startsWith('["end"')) return line;
        const [kind, end] = JSON.parse(line) as [string, { rows: Record<string, number> }];
        return JSON.stringify([
          kind,
          { rows: { ...end.rows, employee: end.rows['employee']! - 1 } },
        ]);
      });
      expect(removed).toBe(true);
      await expect(restoreBackup(owner, broken, identity)).rejects.toThrow(/foreign key/);
    });

    it('into a database of another release', async () => {
      await target.query('ALTER TABLE employee ADD COLUMN shoe_size int');
      try {
        const restoring = restoreBackup(owner, file, identity);
        await expect(restoring).rejects.toThrow(RestoreRefusedError);
        await expect(restoring).rejects.toThrow(/release 4def67c.*employee has other columns/);
      } finally {
        await target.query('ALTER TABLE employee DROP COLUMN shoe_size');
      }
    });
  });

  it('rebuilds every row as an ordinary owner, and leaves the schema as it was', async () => {
    const before = await structure(target);
    const { rows } = await restoreBackup(owner, file, identity);

    const [was, is] = [await contents(source), await contents(target)];
    for (const name of LEFT_OUT_TABLES) {
      expect(was[name]).not.toMatch(/^0 /);
      expect(is[name]).toMatch(/^0 /);
      delete was[name];
      delete is[name];
    }
    expect(is).toEqual(was);
    expect(Object.keys(rows).sort()).toEqual(Object.keys(is).sort());
    expect(await structure(target)).toEqual(before);
  }, 60_000);

  it('refuses a database that already holds something', async () => {
    const before = await contents(target);
    await expect(restoreBackup(owner, file, identity)).rejects.toThrow(/not empty: \w+ has rows/);
    expect(await contents(target)).toEqual(before);
  });

  it('gives an API that people can sign in to, but not with their old session', async () => {
    const restored = await createTestApp({ env: envFor(urls.target) });
    try {
      const { agent } = httpWorkspaceHelpers(() => restored);
      const back = agent();
      const signIn = await back.post(`${api}/auth/login`).send(credentials());
      expect(signIn.status, JSON.stringify(signIn.body)).toBe(200);
      const people = await back.get(`${api}/employees`);
      expect(people.status).toBe(200);
      expect(people.body.total).toBe(7);

      const withOldCookies = (to: NestExpressApplication) =>
        httpWorkspaceHelpers(() => to)
          .agent()
          .get(`${api}/employees`)
          .set('Cookie', oldCookies);
      expect((await withOldCookies(app)).status).toBe(200);
      expect((await withOldCookies(restored)).status).toBe(401);
    } finally {
      await restored.close();
    }
  }, 60_000);
});
