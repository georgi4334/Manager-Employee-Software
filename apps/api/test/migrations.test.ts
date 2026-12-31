import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOCK_LIMIT, migrationProblems } from './support/migration-rules.js';

const folder = path.resolve(import.meta.dirname, '../prisma/migrations');
const names = readdirSync(folder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

/** Written before the rules (docs/adr/0050-safer-releases.md); this list never grows. */
const LAST_BEFORE_THE_RULES = '20261223100000_attendance_auto_checkout';
const COUNT_BEFORE_THE_RULES = 33;

const framed = (...lines: string[]) =>
  ['BEGIN;', `${LOCK_LIMIT};`, '', ...lines, '', 'COMMIT;', ''].join('\n');
const contract = (sql: string) => `-- contract: not used since 38863af\n${sql}`;

describe('migrations', () => {
  it('follow the rules, every one written since', () => {
    const since = names.filter((name) => name > LAST_BEFORE_THE_RULES);
    expect(names.length - since.length).toBe(COUNT_BEFORE_THE_RULES);
    const problems = since.flatMap((name) => {
      const file = path.join(folder, name, 'migration.sql');
      if (!existsSync(file)) return [`${name}: has no migration.sql`];
      return migrationProblems(readFileSync(file, 'utf8')).map((problem) => `${name}: ${problem}`);
    });
    expect(problems).toEqual([]);
  });
});

describe('the frame of a migration', () => {
  it('is a transaction with a lock limit', () => {
    const table = 'CREATE TABLE "note" ("id" UUID NOT NULL);';
    expect(migrationProblems(framed(table))).toEqual([]);
    expect(migrationProblems(`-- Notes (ADR 0099).\n${framed(table)}`)).toEqual([]);
  });

  it('is asked for when it is missing, in whole or in part', () => {
    const table = 'CREATE TABLE "note" ("id" UUID NOT NULL);';
    expect(migrationProblems(table)).toHaveLength(3);
    expect(migrationProblems('')).toHaveLength(3);
    expect(migrationProblems(`BEGIN;\n${table}\nCOMMIT;`)).toEqual([
      `the second statement is not ${LOCK_LIMIT};`,
    ]);
    expect(migrationProblems(framed(table).replace("'5s'", "'5min'"))).toHaveLength(1);
    expect(migrationProblems(framed(table).replace('SET LOCAL', 'SET'))).toHaveLength(1);
    expect(migrationProblems(framed(table).replace('\nCOMMIT;', ''))).toEqual([
      'does not end with COMMIT; on a line of its own',
    ]);
    expect(migrationProblems(`BEGIN; ${LOCK_LIMIT}; ${table} COMMIT;`)).toEqual([
      'does not end with COMMIT; on a line of its own',
    ]);
  });

  it('is not opened again in the middle', () => {
    expect(migrationProblems(framed('SELECT 1;', 'COMMIT;', 'BEGIN;', 'SELECT 2;'))).toEqual([
      'has a second COMMIT',
      'has a second BEGIN',
    ]);
    expect(migrationProblems(framed('SET lock_timeout = 0;'))).toEqual([
      'changes the lock limit again',
    ]);
    expect(migrationProblems(framed('RESET lock_timeout;'))).toHaveLength(1);
  });

  it('is not confused by the body of a function', () => {
    const body = framed(
      'CREATE FUNCTION public.f() RETURNS trigger LANGUAGE plpgsql AS $$',
      'BEGIN',
      "  IF NEW.id IS NULL THEN RAISE EXCEPTION 'it''s; COMMIT;'; END IF;",
      '  RETURN NEW;',
      'END;',
      '$$;',
    );
    expect(migrationProblems(body)).toEqual([]);
  });

  it('is left out for an index built without blocking, which stands alone', () => {
    const index = 'CREATE INDEX CONCURRENTLY "note_day" ON "note" ("day");';
    expect(migrationProblems(`-- A large table.\n${index}\n`)).toEqual([]);
    expect(migrationProblems(framed(index))).toHaveLength(1);
    expect(migrationProblems(`${index}\n${index.replace('note_day', 'note_day2')}`)).toHaveLength(
      1,
    );
  });
});

describe('a change the running version may not survive', () => {
  it.each([
    ['DROP TABLE "note";', 'drops something'],
    ['ALTER TABLE "note" DROP COLUMN "day";', 'drops something'],
    ['ALTER TABLE "note" DROP "day";', 'drops something'],
    ['alter table note drop if exists day;', 'drops something'],
    ['ALTER TABLE "note" ALTER COLUMN "day" DROP DEFAULT;', 'drops something'],
    ['ALTER TABLE "note" RENAME COLUMN "day" TO "date";', 'renames something'],
    ['ALTER TABLE "note" RENAME TO "memo";', 'renames something'],
    ['ALTER TABLE "note" ALTER COLUMN "day" SET NOT NULL;', 'makes a column required'],
    ['ALTER TABLE "note" ALTER COLUMN "day" SET DATA TYPE TEXT;', "changes a column's type"],
    ['ALTER TABLE "note" ALTER "day" TYPE TEXT;', "changes a column's type"],
    ['ALTER TABLE "note" ADD COLUMN "day" DATE NOT NULL;', 'adds a required column'],
    ['ALTER TABLE "note" ADD "day" DATE NOT NULL;', 'adds a required column'],
    [
      'ALTER TABLE "note" ADD COLUMN "a" INT DEFAULT 1, ADD COLUMN "b" NUMERIC(10, 2) NOT NULL;',
      'adds a required column',
    ],
    ['DO $$ BEGIN\n  ALTER TABLE "note" DROP COLUMN "day";\nEND $$;', 'drops something'],
  ])('is refused without a reason: %s', (sql, problem) => {
    const found = migrationProblems(framed(sql));
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(problem);
    expect(migrationProblems(contract(framed(sql)))).toEqual([]);
  });

  it('names the line', () => {
    const sql = framed('SELECT 1;', 'DROP TABLE "note";');
    expect(migrationProblems(sql)[0]).toMatch(/^line 5 drops something/);
  });

  it('needs a real reason, in the first line, and keeps the frame', () => {
    const drop = 'DROP TABLE "note";';
    expect(migrationProblems(`-- contract: it is fine\n${framed(drop)}`)).toHaveLength(1);
    expect(migrationProblems(framed('-- contract: not used since 38863af', drop))).toHaveLength(1);
    expect(migrationProblems(contract(drop))).toHaveLength(3);
  });

  it.each([
    'ALTER TABLE "note" ADD COLUMN "day" DATE;',
    'ALTER TABLE "note" ADD COLUMN "day" DATE NOT NULL DEFAULT CURRENT_DATE;',
    'ALTER TABLE "note" ADD COLUMN "tenant_id" UUID NOT NULL DEFAULT public.app_current_tenant();',
    'ALTER TABLE "note" ADD COLUMN "n" INT CHECK ("n" IS NOT NULL AND "n" > 0);',
    'ALTER TABLE "note" ADD CONSTRAINT "note_day_check" CHECK ("day" IS NOT NULL);',
    'ALTER TABLE "note" DROP CONSTRAINT "note_day_check";',
    'ALTER TABLE "note" ALTER COLUMN "day" DROP NOT NULL;',
    'ALTER TABLE "note" ALTER COLUMN "day" SET DEFAULT CURRENT_DATE;',
    'DROP INDEX "note_day";',
    'DROP TRIGGER "note_check" ON "note";',
    'CREATE TABLE "drop" ("rename" TEXT NOT NULL, "type" TEXT NOT NULL);',
    'INSERT INTO "note" ("text") VALUES (\'DROP TABLE "note"; RENAME\');',
    '-- Later: DROP TABLE "note";\nSELECT 1;',
  ])('is not seen in: %s', (sql) => {
    expect(migrationProblems(framed(sql))).toEqual([]);
  });
});
