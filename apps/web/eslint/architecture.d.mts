import type { Rule } from 'eslint';

export type Layer = 'shared' | 'features' | 'app' | 'testing' | 'entry' | 'unknown';
export interface Problem {
  messageId: string;
  data?: Record<string, string>;
}

export declare const SHARED: readonly string[];
export declare function relativeToSrc(srcRoot: string, file: string): string | null;
export declare function locate(rel: string): { layer: Layer; name: string | null };
export declare function unitOf(rel: string): string;
export declare function specifierFor(from: string, to: string): string;
export declare function checkImport(from: string, to: string): Problem | null;
export declare function badName(rel: string): string | null;
export declare function mayRequest(rel: string): boolean;

declare const rule: Rule.RuleModule;
export default rule;
