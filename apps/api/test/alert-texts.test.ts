import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { sourceFiles } from './support/table-access.js';

const src = path.resolve(import.meta.dirname, '../src');

/**
 * Error alerts leave the server with our log text in them (docs/adr/0048-backups-and-error-alerts.md), so the text must
 * be a fixed string: `logger.error({ err, ... }, 'Fixed text')`, never one built from values.
 */
function problems(code: string, file = 'sample.ts'): string[] {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      /^(error|fatal)$/.test(node.expression.name.text) &&
      /logger$/i.test(node.expression.expression.getText(source))
    ) {
      const [fields, text] = node.arguments;
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      const hasError =
        fields !== undefined &&
        ts.isObjectLiteralExpression(fields) &&
        fields.properties.some((p) => p.name?.getText(source) === 'err');
      if (!hasError) found.push(`${file}:${line} has no { err }, so it alerts nobody`);
      if (!text || !ts.isStringLiteral(text)) found.push(`${file}:${line} has no fixed text`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe('log lines that become alerts', () => {
  it('carry the error and a fixed text, everywhere', () => {
    const files = sourceFiles(src).filter((file) => !file.includes('generated'));
    let calls = 0;
    const found = files.flatMap((file) => {
      const code = readFileSync(file, 'utf8');
      calls += code.match(/logger\.(error|fatal)\(/gi)?.length ?? 0;
      return problems(code, path.relative(src, file).replaceAll(path.sep, '/'));
    });
    expect(found).toEqual([]);
    expect(calls).toBeGreaterThan(10);
  });

  it('are noticed when they are not', () => {
    expect(problems("this.logger.error({ err: error }, 'Failed');")).toEqual([]);
    expect(problems('this.logger.error({ err: error }, `Failed for ${name}`);')).toHaveLength(1);
    expect(problems("this.logger.error({ err: error }, 'Failed for ' + name);")).toHaveLength(1);
    expect(problems("this.logger.error('Failed');")).toHaveLength(2);
    expect(problems("this.logger.fatal(error, 'Failed');")).toHaveLength(1);
  });
});
