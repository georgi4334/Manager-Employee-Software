/**
 * Where demo data may be written (CLAUDE.md "Demo data"): only when NODE_ENV is explicitly development or test (an unset
 * NODE_ENV defaults to development in `config/env.ts`, so it is not proof of anything), and only to a database on this
 * machine unless the caller passes `allowRemote`. A shell that still points at a hosted database must never get fake
 * records into a real workspace.
 */

const LOCAL_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  '[::1]',
  'host.docker.internal',
  'postgres',
  'db',
]);

/** The host of a Postgres URL, lower-cased; null when it cannot be read. */
export function databaseHost(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase() || null;
  } catch {
    return null;
  }
}

export type DemoRefusal = 'not_development' | 'remote_database';

/** Why demo data must not be written here, or null when it may. */
export function demoSeedRefusal(
  env: Record<string, string | undefined>,
  allowRemote = false,
): DemoRefusal | null {
  if (env.NODE_ENV !== 'development' && env.NODE_ENV !== 'test') return 'not_development';
  if (allowRemote) return null;
  for (const url of [env.DATABASE_URL, env.SYSTEM_DATABASE_URL]) {
    const host = databaseHost(url);
    if (host === null || !LOCAL_HOSTS.has(host)) return 'remote_database';
  }
  return null;
}
