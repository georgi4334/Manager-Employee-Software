import type { Rule } from 'eslint';

export interface ModuleEntry {
  readonly uses: readonly string[];
  readonly exposes: readonly string[];
}

export type ModuleMap = Readonly<Record<string, ModuleEntry>>;

export interface Location {
  /** The first folder under src, '' for the entry files (main.ts, app.module.ts, ...). */
  readonly layer: string;
  readonly module: string | null;
  /** The path inside the module (or the layer), without extension. */
  readonly file: string;
}

export interface Problem {
  readonly messageId: 'layer' | 'unknownModule' | 'undeclared' | 'internal';
  readonly data: Readonly<Record<string, string>>;
}

export function locate(srcRoot: string, file: string): Location | null;
export function isPublic(entry: ModuleEntry, file: string): boolean;
export function checkImport(
  modules: ModuleMap,
  from: Location | null,
  to: Location | null,
): Problem | null;
export function cyclesIn(modules: ModuleMap): string[][];

declare const rule: Rule.RuleModule;
export default rule;
