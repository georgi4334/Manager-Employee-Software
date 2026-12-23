import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

/** Prisma model → table name (`@@map`), from the schema. */
export function schemaTables(schemaFile: string): Map<string, string> {
  const schema = readFileSync(schemaFile, 'utf8');
  const tables = new Map<string, string>();
  for (const match of schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    const [, model = '', body = ''] = match;
    tables.set(model, /@@map\("(\w+)"\)/.exec(body)?.[1] ?? model);
  }
  return tables;
}

const READS = new Set([
  'findMany',
  'findFirst',
  'findFirstOrThrow',
  'findUnique',
  'findUniqueOrThrow',
  'count',
  'aggregate',
  'groupBy',
]);
const WRITES = new Set([
  'create',
  'createMany',
  'createManyAndReturn',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'upsert',
  'delete',
  'deleteMany',
]);
const RAW_TAGS = /(?:\$queryRaw|\$executeRaw|Prisma\.sql)$/;
const RAW_CALLS = /(?:\$queryRawUnsafe|\$executeRawUnsafe)$/;
const SQL_TABLE =
  /\b(delete\s+from|insert\s+into|update|from|join)\s+(?:public\.)?"?([a-z_][a-z0-9_]*)"?/gi;

export interface TableAccess {
  readonly table: string;
  readonly kind: 'read' | 'write';
  /** `file:line`, for messages. */
  readonly at: string;
}

/**
 * Which tables a source file touches: Prisma delegate calls (`tx.leaveRequest.findMany(...)`) and table names in raw
 * SQL. Nested writes and relation reads (`include`, `select` of a relation) are not seen.
 */
export function tableAccesses(
  file: string,
  tables: Map<string, string>,
  /** Where to read it, when `file` is a shorter name for messages. */
  fullPath = file,
): TableAccess[] {
  const delegates = new Map(
    [...tables].map(([model, table]) => [model[0]!.toLowerCase() + model.slice(1), table]),
  );
  const known = new Set(tables.values());
  const text = readFileSync(fullPath, 'utf8');
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const found: TableAccess[] = [];
  const at = (node: ts.Node) =>
    `${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;

  const sql = (node: ts.Node, body: string) => {
    for (const match of body.matchAll(SQL_TABLE)) {
      const [, keyword = '', table = ''] = match;
      if (!known.has(table)) continue;
      const kind = /^(from|join)$/i.test(keyword) ? 'read' : 'write';
      found.push({ table, kind, at: at(node) });
    }
  };
  const templateText = (template: ts.TemplateLiteral) =>
    ts.isNoSubstitutionTemplateLiteral(template)
      ? template.text
      : [template.head.text, ...template.templateSpans.map((span) => span.literal.text)].join(
          ' ? ',
        );

  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const method = node.expression.name.text;
      const target = node.expression.expression;
      if (
        (READS.has(method) || WRITES.has(method)) &&
        ts.isPropertyAccessExpression(target) &&
        target.expression.kind !== ts.SyntaxKind.ThisKeyword
      ) {
        const table = delegates.get(target.name.text);
        if (table) found.push({ table, kind: WRITES.has(method) ? 'write' : 'read', at: at(node) });
      }
      const first = node.arguments[0];
      if (
        RAW_CALLS.test(node.expression.getText(source)) &&
        first &&
        ts.isStringLiteralLike(first)
      ) {
        sql(node, first.text);
      }
    }
    if (ts.isTaggedTemplateExpression(node) && RAW_TAGS.test(node.tag.getText(source))) {
      sql(node, templateText(node.template));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Every non-test TypeScript file of a folder, recursively. */
export function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [full] : [];
  });
}
