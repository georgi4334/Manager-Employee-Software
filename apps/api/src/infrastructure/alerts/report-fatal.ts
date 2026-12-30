import { EnvValidationError } from '../../config/env.js';
import { parseSentryDsn } from '../../config/sentry-dsn.js';
import { Alerts } from './alerts.js';

/** Which variables are wrong. An issue reads `NAME: what is wrong`; only the name is taken. */
function variablesIn(error: unknown): string | undefined {
  if (!(error instanceof EnvValidationError)) return undefined;
  const names = new Set(error.issues.map((issue) => issue.split(':')[0]!));
  return [...names].join(' ').slice(0, 200);
}

/**
 * An alert from a process that is about to end, e.g. because it could not start. It reads what it needs from the raw
 * environment: the configuration itself may be what is broken. Never throws; waits at most a few seconds.
 */
export async function reportFatal(
  error: unknown,
  text: string,
  raw: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const commit = raw['RENDER_GIT_COMMIT'];
  const alerts = new Alerts(
    parseSentryDsn(raw['SENTRY_DSN']),
    {
      environment: raw['NODE_ENV'] === 'production' ? 'production' : 'development',
      release: commit && /^[0-9a-f]{7,40}$/.test(commit) ? commit : null,
    },
    fetchImpl,
  );
  alerts.report({ error, text, level: 'fatal', fields: { variables: variablesIn(error) } });
  await alerts.flush();
}
