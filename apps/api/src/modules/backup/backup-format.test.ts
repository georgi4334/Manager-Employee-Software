import {
  BackupFileError,
  endLine,
  headerLine,
  readBackup,
  tableLine,
  type BackupHeader,
  type BackupPart,
} from './backup-format.js';

const header: BackupHeader = {
  createdAt: '2027-01-04T00:17:00.000Z',
  release: '4def67c',
  tables: { employee: [['id', 'uuid']], team: [['id', 'uuid']] },
  leftOut: ['session'],
};
const good = [
  headerLine(header),
  tableLine('employee'),
  '{"id":1}',
  '{"id":2}',
  '{"id":3}',
  tableLine('team'),
  endLine({ employee: 3, team: 0 }),
];

async function read(lines: string[], limits?: { maxRows?: number; maxChars?: number }) {
  async function* source() {
    yield* lines;
  }
  const parts: BackupPart[] = [];
  for await (const part of readBackup(source(), limits)) parts.push(part);
  return parts;
}

describe('readBackup', () => {
  it('gives the header, the rows by table and the counts', async () => {
    expect(await read(good)).toEqual([
      { kind: 'header', header },
      { kind: 'rows', table: 'employee', rows: ['{"id":1}', '{"id":2}', '{"id":3}'] },
      { kind: 'end', rows: { employee: 3, team: 0 } },
    ]);
  });

  it.each([
    ['rows', { maxRows: 2 }],
    ['characters', { maxChars: 16 }],
  ])('splits a long table by %s', async (_label, limits) => {
    const parts = await read(good, limits);
    expect(parts.filter((p) => p.kind === 'rows').map((p) => p.rows.length)).toEqual([2, 1]);
  });

  it.each<[string, string[], RegExp]>([
    ['an empty file', [], /stops early/],
    ['a file without its end', good.slice(0, -1), /stops early/],
    ['a missing row', good.toSpliced(3, 1), /all rows of employee/],
    ['an extra row', good.toSpliced(3, 0, '{"id":9}'), /all rows of employee/],
    ['a missing table', good.toSpliced(5, 1), /all rows of team/],
    ['a table twice', good.toSpliced(5, 0, tableLine('employee')), /twice/],
    ['a table the header does not name', good.toSpliced(5, 0, tableLine('pg_authid')), /not name/],
    [
      'a table named like an object method',
      good.toSpliced(5, 0, tableLine('toString')),
      /not name/,
    ],
    ['rows before a table', [good[0]!, '{"id":1}'], /before the first table/],
    ['something after the end', [...good, '{"id":4}'], /after its end/],
    ['a damaged line', good.toSpliced(5, 0, '["table",'), /damaged/],
    ['an unknown marker', good.toSpliced(5, 0, '["drop","employee"]'), /unknown marker/],
    ['another kind of file', ['["something",{}]'], /not an InTime backup/],
    ['plain text', ['hello'], /damaged/],
    ['no header', good.slice(1), /not an InTime backup/],
    [
      'a newer format',
      [good[0]!.replace('"version":1', '"version":2'), ...good.slice(1)],
      /version/,
    ],
  ])('refuses %s', async (_label, lines, message) => {
    const reading = read(lines);
    await expect(reading).rejects.toThrow(BackupFileError);
    await expect(reading).rejects.toThrow(message);
  });
});
