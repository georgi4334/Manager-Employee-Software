import path from 'node:path';

/** The repository: this file is in apps/api/src/cli, or in apps/api/dist/cli once built. */
const ROOT = path.resolve(import.meta.dirname, '../../../..');

/** A path from the command line, seen from where the command was typed (pnpm changes into the package). */
export function typedPath(value: string): string {
  return path.resolve(process.env.INIT_CWD ?? process.cwd(), value);
}

/** Whether a file would lie in the repository, which is public. */
export function isInRepository(file: string): boolean {
  const relative = path.relative(ROOT, file);
  return !relative.startsWith('..') && !path.isAbsolute(relative);
}
