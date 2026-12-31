/** What a new migration must look like (docs/adr/0050-safer-releases.md, section 2). */
export const LOCK_LIMIT = "SET LOCAL lock_timeout = '5s'";
const CONTRACT = /^-- contract: not used since [0-9a-f]{7,40}\b/;

const TOKENS = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|"(?:[^"]|"")*"|\$(\w*)\$([\s\S]*?)\$\1\$/g;
const blank = (text: string, by = ' ') => text.replace(/[^\n]/g, by);

/**
 * The SQL with comments, strings and names blanked out, every character still at its place, so that keywords can be
 * searched. Function bodies (`$$ … $$`) are blanked too, or treated like the rest.
 */
function keywords(sql: string, bodies: 'hide' | 'show'): string {
  return sql.replace(TOKENS, (token, tag: string | undefined, body: string | undefined) => {
    if (token.startsWith('"')) return `"${blank(token.slice(1, -1), '_')}"`;
    if (body === undefined || bodies === 'hide') return blank(token);
    const fence = blank(`$${tag ?? ''}$`);
    return fence + keywords(body, bodies) + fence;
  });
}

interface Statement {
  /** As written, without the comments before it. */
  readonly text: string;
  readonly keywords: string;
}

function statements(sql: string): Statement[] {
  const found: Statement[] = [];
  let end = 0;
  for (const part of keywords(sql, 'hide').split(';')) {
    const start = end + (part.length - part.trimStart().length);
    end += part.length;
    if (part.trim()) found.push({ text: sql.slice(start, end).trim(), keywords: part.trim() });
    end += 1;
  }
  return found;
}

/** Dropping these takes nothing away that the running version reads or writes. */
const HARMLESS_DROPS = 'CONSTRAINT|NOT|INDEX|TRIGGER|POLICY';
const NOT_A_COLUMN = 'CONSTRAINT|CHECK|UNIQUE|PRIMARY|FOREIGN|EXCLUDE|VALUE|GENERATED';

const RISKS: readonly { readonly what: string; readonly pattern: RegExp }[] = [
  {
    what: 'drops something',
    pattern: new RegExp(`\\bDROP\\s+(?!(?:${HARMLESS_DROPS})\\b)["\\w]`, 'gi'),
  },
  { what: 'renames something', pattern: /\bRENAME\b/gi },
  { what: 'makes a column required', pattern: /\bSET\s+NOT\s+NULL\b/gi },
  {
    what: "changes a column's type",
    pattern: /\bALTER\s+(?:COLUMN\s+)?(?:"[^"]*"|\w+)\s+(?:SET\s+DATA\s+)?TYPE\b/gi,
  },
];
const NEW_COLUMN = new RegExp(
  `\\bADD\\s+(?:COLUMN\\s+)?(?:IF\\s+NOT\\s+EXISTS\\s+)?(?!(?:${NOT_A_COLUMN})\\b)["\\w][^,;]*`,
  'gi',
);

/** What the version still running, or an older one after a rollback, may not survive. */
function risks(sql: string): string[] {
  const text = keywords(sql, 'show');
  const line = (index: number) => sql.slice(0, index).split('\n').length;
  const found = RISKS.flatMap(({ what, pattern }) =>
    [...text.matchAll(pattern)].map((match) => ({ line: line(match.index), what })),
  );
  // Commas and "NOT NULL" inside brackets (`NUMERIC(10, 2)`, `CHECK (…)`) do not belong to the column itself.
  let flat = text;
  while (/\([^()]*\)/.test(flat)) flat = flat.replace(/\([^()]*\)/g, (group) => blank(group));
  for (const match of flat.matchAll(NEW_COLUMN)) {
    const required = /\bNOT\s+NULL\b|\bPRIMARY\s+KEY\b/i.test(match[0]);
    if (required && !/\bDEFAULT\b|\bGENERATED\b|serial\b/i.test(match[0])) {
      found.push({ line: line(match.index), what: 'adds a required column without a default' });
    }
  }
  return found.sort((a, b) => a.line - b.line).map((risk) => `line ${risk.line} ${risk.what}`);
}

function frameProblems(sql: string): string[] {
  const all = statements(sql);
  if (all.some((statement) => /\bCONCURRENTLY\b/i.test(statement.keywords))) {
    return all.length === 1
      ? []
      : ['CONCURRENTLY cannot run in a transaction: give it its own file'];
  }
  const found: string[] = [];
  if (all[0]?.text !== 'BEGIN') found.push('does not start with BEGIN;');
  if (all[1]?.text !== LOCK_LIMIT) found.push(`the second statement is not ${LOCK_LIMIT};`);
  // On a line of its own: the runbook leaves this line out to see why a migration failed, without changing anything.
  if (all.at(-1)?.text !== 'COMMIT' || !sql.trimEnd().endsWith('\nCOMMIT;')) {
    found.push('does not end with COMMIT; on a line of its own');
  }
  for (const statement of all.slice(2, -1)) {
    if (/^(?:BEGIN|START|COMMIT|END|ROLLBACK|ABORT)\b/i.test(statement.keywords)) {
      found.push(`has a second ${statement.text}`);
    }
    if (/^(?:SET|RESET)\b.*\block_timeout\b/is.test(statement.keywords)) {
      found.push('changes the lock limit again');
    }
  }
  return found;
}

/** Why a migration is refused; empty when it may be merged. */
export function migrationProblems(sql: string): string[] {
  const risky = CONTRACT.test(sql) ? [] : risks(sql);
  return [
    ...frameProblems(sql),
    ...risky.map(
      (risk) => `${risk}, but the first line is not "-- contract: not used since <commit>"`,
    ),
  ];
}
