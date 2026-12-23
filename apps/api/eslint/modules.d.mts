import type { ModuleMap } from './module-boundaries.mjs';

export const MODULES: ModuleMap;

export const ALLOWED_CYCLES: readonly {
  readonly modules: readonly string[];
  readonly why: string;
}[];
