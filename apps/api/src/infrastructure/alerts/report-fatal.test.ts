import { EnvValidationError, parseEnv } from '../../config/env.js';
import { reportFatal } from './report-fatal.js';

const raw = {
  NODE_ENV: 'production',
  SENTRY_DSN: `https://${'a'.repeat(32)}@o1.ingest.de.sentry.io/2`,
  RENDER_GIT_COMMIT: '4def67c0123456789012345678901234567890ab',
};
const answer = () => vi.fn<typeof fetch>(async () => new Response('{}'));

describe('reportFatal', () => {
  it('names the variables a start failed on, never their values', async () => {
    const env = {
      ...raw,
      DATABASE_URL: 'mysql://user:supersecret@h/db',
      JWT_ACCESS_SECRET: 'short',
    };
    let problem: unknown;
    try {
      parseEnv(env);
    } catch (error) {
      problem = error;
    }
    expect(problem).toBeInstanceOf(EnvValidationError);
    const fetchImpl = answer();
    await reportFatal(problem, 'The API could not start', env, fetchImpl);
    const body = String(fetchImpl.mock.calls[0]![1]!.body);
    const event = JSON.parse(body.split('\n')[2]!) as { tags: Record<string, string> };
    expect(event).toMatchObject({
      level: 'fatal',
      environment: 'production',
      release: raw.RENDER_GIT_COMMIT,
      exception: { values: [{ type: 'EnvValidationError', value: 'The API could not start' }] },
    });
    expect(event.tags['variables']!.split(' ')).toEqual(
      expect.arrayContaining(['DATABASE_URL', 'JWT_ACCESS_SECRET', 'WEB_APP_URL']),
    );
    expect(body).not.toMatch(/supersecret|short|mysql/);
  });

  it('is silent without a DSN, or with one of another region', async () => {
    const fetchImpl = answer();
    await reportFatal(new Error('x'), 'Failed', {}, fetchImpl);
    const us = raw.SENTRY_DSN.replace('.de.', '.us.');
    await reportFatal(new Error('x'), 'Failed', { ...raw, SENTRY_DSN: us }, fetchImpl);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
