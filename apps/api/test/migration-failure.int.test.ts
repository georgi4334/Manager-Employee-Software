import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  describeDatabaseError,
  failedMigration,
  whyItFails,
} from '../src/cli/migration-failure.js';
import { testDbUrls } from './db-urls.js';
import { LOCK_LIMIT } from './support/migration-rules.js';

const url = testDbUrls()?.owner;
const migration = (...lines: string[]) =>
  ['BEGIN;', `${LOCK_LIMIT};`, ...lines, 'COMMIT;', ''].join('\n');

/** What the pipeline prints when a migration fails; its log is public (docs/adr/0050-safer-releases.md). */
describe.skipIf(!url)('why a migration failed (real database)', () => {
  let client: pg.Client;
  const exists = async (table: string) =>
    (await client.query(`SELECT to_regclass('${table}') IS NOT NULL AS found`)).rows[0].found;

  beforeAll(async () => {
    client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query('CREATE TABLE failure_probe (email text)');
    await client.query("INSERT INTO failure_probe VALUES ('dan@acme.eu'), ('dan@acme.eu')");
  });
  afterAll(async () => {
    await client.query('DROP TABLE IF EXISTS failure_probe');
    await client.end();
  });

  it('names a mistake in the file and changes nothing', async () => {
    const sql = migration(
      'CREATE TABLE failure_new (id int);',
      'ALTER TABLE nope ADD COLUMN x int;',
    );
    expect(await whyItFails(client, sql)).toBe('42P01, relation "nope" does not exist');
    expect(await exists('failure_new')).toBe(false);
  });

  it('never repeats the data of a row', async () => {
    const unique = 'ALTER TABLE failure_probe ADD CONSTRAINT failure_unique UNIQUE (email);';
    const twice = await whyItFails(client, migration(unique));
    expect(twice).toBe('23505, table failure_probe, constraint failure_unique');
    const cast = 'ALTER TABLE failure_probe ALTER COLUMN email TYPE int USING email::int;';
    expect(await whyItFails(client, migration(cast))).toBe('22P02');
  });

  it('says so when the table is busy', async () => {
    const other = new pg.Client({ connectionString: url });
    await other.connect();
    try {
      await other.query('BEGIN');
      await other.query('LOCK TABLE failure_probe IN ACCESS SHARE MODE');
      const add = migration('ALTER TABLE failure_probe ADD COLUMN x int;').replace(
        "'5s'",
        "'50ms'",
      );
      expect(await whyItFails(client, add)).toBe('55P03, a table was busy for too long');
    } finally {
      await other.end();
    }
  });

  it('changes nothing either when the file works by now', async () => {
    const sql = migration('CREATE TABLE failure_new (id int);');
    expect(await whyItFails(client, sql)).toMatch(/^it works now/);
    expect(await exists('failure_new')).toBe(false);
  });

  it('does not try a file without a transaction', async () => {
    for (const sql of [
      'CREATE TABLE failure_new (id int);',
      'CREATE INDEX CONCURRENTLY failure_index ON failure_probe (email);',
    ]) {
      expect(await whyItFails(client, sql)).toMatch(/^it has no transaction/);
    }
    expect(await exists('failure_new')).toBe(false);
    expect(await exists('failure_index')).toBe(false);
  });

  it('finds the migration that stops the release, unless it is marked as undone', async () => {
    expect(await failedMigration(client)).toBeNull();
    await client.query('BEGIN');
    try {
      await client.query(
        `INSERT INTO _prisma_migrations (id, checksum, migration_name, applied_steps_count)
         VALUES ('failure-probe', 'x', '20270101000000_probe', 0)`,
      );
      expect(await failedMigration(client)).toBe('20270101000000_probe');
      await client.query(
        "UPDATE _prisma_migrations SET rolled_back_at = now() WHERE id = 'failure-probe'",
      );
      expect(await failedMigration(client)).toBeNull();
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('gives only the code of a lost connection, whose text names the server', async () => {
    const nowhere = new pg.Client({ connectionString: 'postgresql://owner:secret@127.0.0.1:1/x' });
    const error = await nowhere.connect().catch((reason: unknown) => reason);
    expect(describeDatabaseError(error)).toBe('ECONNREFUSED');
  });

  it('keeps quiet about an error it does not know', () => {
    expect(describeDatabaseError(new Error('no route to db.example.eu'))).toBe('unknown');
    const odd = Object.assign(new Error('x'), { code: 'db.example.eu' });
    expect(describeDatabaseError(odd)).toBe('unknown');
    expect(describeDatabaseError('secret')).toBe('unknown');
  });
});
