import { parseSentryDsn } from './sentry-dsn.js';

const KEY = 'a'.repeat(32);

describe('parseSentryDsn', () => {
  it('reads a DSN of the EU region', () => {
    expect(parseSentryDsn(`https://${KEY}@o4501.ingest.de.sentry.io/4502`)).toEqual({
      key: KEY,
      host: 'o4501.ingest.de.sentry.io',
      projectId: '4502',
    });
  });

  it.each([
    ['nothing', undefined],
    ['an empty value', ''],
    ['garbage', 'not a url'],
    ['the US region', `https://${KEY}@o4501.ingest.us.sentry.io/4502`],
    ['the old address without a region', `https://${KEY}@o4501.ingest.sentry.io/4502`],
    ['a look-alike host', `https://${KEY}@o4501.ingest.de.sentry.io.example.com/4502`],
    ['plain http', `http://${KEY}@o4501.ingest.de.sentry.io/4502`],
    ['another port', `https://${KEY}@o4501.ingest.de.sentry.io:8443/4502`],
    ['no key', 'https://o4501.ingest.de.sentry.io/4502'],
    ['no project', `https://${KEY}@o4501.ingest.de.sentry.io/`],
    ['a project that is not a number', `https://${KEY}@o4501.ingest.de.sentry.io/api/x`],
  ])('refuses %s', (_label, value) => {
    expect(parseSentryDsn(value)).toBeNull();
  });
});
