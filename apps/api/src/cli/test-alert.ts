import { parseSentryDsn } from '../config/sentry-dsn.js';
import { reportFatal } from '../infrastructure/alerts/report-fatal.js';

/**
 * Usage: SENTRY_DSN=... pnpm --filter @intime/api alerts:test — sends one alert, to see that it arrives and what it
 * contains (docs/adr/0048-backups-and-error-alerts.md).
 */
class AlertTest extends Error {
  override readonly name = 'AlertTest';
}

if (!parseSentryDsn(process.env.SENTRY_DSN)) {
  console.error('SENTRY_DSN is missing or not a DSN of the EU region (…ingest.de.sentry.io).');
  process.exitCode = 2;
} else {
  let answer = 'no answer';
  const watched: typeof fetch = async (...request) => {
    const response = await fetch(...request);
    answer = `HTTP ${response.status}`;
    return response;
  };
  await reportFatal(
    new AlertTest('This message is never sent'),
    'Test alert',
    process.env,
    watched,
  );
  const arrived = answer === 'HTTP 200';
  console.log(arrived ? 'Sent. It appears in Sentry as "AlertTest".' : `Not accepted: ${answer}.`);
  if (!arrived) process.exitCode = 1;
}
