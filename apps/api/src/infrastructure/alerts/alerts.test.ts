import { Logger } from '@nestjs/common';
import type { MockInstance } from 'vitest';
import { Alerts } from './alerts.js';

const DSN = { key: 'publickey', host: 'o1.ingest.de.sentry.io', projectId: '42' };
const MINUTE = 60_000;

function setup(answer: () => Promise<Response> = async () => new Response('{}')) {
  const clock = { now: Date.parse('2027-01-04T08:00:00Z') };
  const fetchImpl = vi.fn<typeof fetch>(answer);
  const alerts = new Alerts(
    DSN,
    { environment: 'production', release: '4def67c' },
    fetchImpl,
    () => clock.now,
  );
  const sent = () =>
    fetchImpl.mock.calls.map(([, init]) =>
      String(init!.body)
        .split('\n')
        .map((line) => JSON.parse(line) as Record<string, unknown>),
    );
  return { alerts, clock, fetchImpl, sent };
}

describe('Alerts', () => {
  let warn: MockInstance;
  beforeEach(() => {
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('posts an envelope to the project in the EU region', async () => {
    const { alerts, fetchImpl, sent } = setup();
    alerts.report({ error: new Error('secret'), text: 'Worker run failed' });
    await alerts.flush();
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('https://o1.ingest.de.sentry.io/api/42/envelope/');
    expect(init).toMatchObject({ method: 'POST' });
    expect(new Headers(init!.headers).get('x-sentry-auth')).toContain('sentry_key=publickey');
    const [header, item, event] = sent()[0]!;
    expect(header!['event_id']).toBe(event!['event_id']);
    expect(item).toEqual({ type: 'event' });
    expect(event).toMatchObject({ level: 'error', environment: 'production' });
    expect(JSON.stringify(sent())).not.toContain('secret');
  });

  describe('fromLog', () => {
    it.each([
      ['an error of ours', [{ context: 'A', err: new Error('x') }, 'Failed'], 50, 1],
      ['a fatal one', [{ context: 'A', err: new Error('x') }, 'Failed'], 60, 1],
      ['one without a text', [{ context: 'A', err: new Error('x') }, undefined], 50, 1],
      ['a warning', [{ context: 'A', err: new Error('x') }, 'Failed'], 40, 0],
      ["pino-http's line about the same request", [{ res: {}, err: new Error('x') }, 'x'], 50, 0],
      ['a line without an error', [{ context: 'A' }, 'Failed'], 50, 0],
      ['a bare text', ['Failed'], 50, 0],
      ['nothing', [], 50, 0],
    ])('%s', async (_label, args, level, times) => {
      const { alerts, fetchImpl } = setup();
      alerts.fromLog(args, level);
      await alerts.flush();
      expect(fetchImpl).toHaveBeenCalledTimes(times);
    });

    it('passes the class, the text and the technical fields on', async () => {
      const { alerts, sent } = setup();
      const fields = {
        context: 'RemindersService',
        err: new Error('x'),
        step: 'timers',
        userId: 'u',
      };
      alerts.fromLog([fields, 'A sweep step failed'], 60);
      await alerts.flush();
      const event = sent()[0]![2]!;
      expect(event).toMatchObject({
        level: 'fatal',
        logger: 'RemindersService',
        tags: { step: 'timers' },
        exception: { values: [{ value: 'A sweep step failed' }] },
      });
    });
  });

  it('sends the same error once in ten minutes', async () => {
    const { alerts, clock, fetchImpl } = setup();
    const fail = () => alerts.report({ error: new Error('x'), text: 'Failed' });
    fail();
    clock.now += 9 * MINUTE;
    fail();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    clock.now += MINUTE;
    fail();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    await alerts.flush();
  });

  it('sends at most 30 different errors an hour', async () => {
    const { alerts, clock, fetchImpl } = setup();
    const burst = () => {
      for (let i = 0; i < 50; i++) alerts.report({ error: new Error('x'), text: `Failed ${i}` });
    };
    burst();
    expect(fetchImpl).toHaveBeenCalledTimes(30);
    clock.now += 60 * MINUTE;
    burst();
    expect(fetchImpl).toHaveBeenCalledTimes(60);
    await alerts.flush();
  });

  it('pauses as long as the service asks for', async () => {
    const { alerts, clock, fetchImpl } = setup(
      async () => new Response(null, { status: 429, headers: { 'retry-after': '120' } }),
    );
    alerts.report({ error: new Error('x'), text: 'One' });
    await alerts.flush();
    clock.now += MINUTE;
    alerts.report({ error: new Error('x'), text: 'Two' });
    alerts.checkIn({ slug: 'm', crontab: '0 0 * * *', marginMinutes: 5 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    clock.now += MINUTE;
    alerts.report({ error: new Error('x'), text: 'Two' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    await alerts.flush();
  });

  it('only warns, and rarely, when the service does not answer', async () => {
    const { alerts } = setup(async () => {
      throw new TypeError('fetch failed');
    });
    for (const text of ['One', 'Two', 'Three']) alerts.report({ error: new Error('x'), text });
    await expect(alerts.flush()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('does not wait for ever', async () => {
    const { alerts } = setup(() => new Promise(() => undefined));
    alerts.report({ error: new Error('x'), text: 'One' });
    await expect(alerts.flush(20)).resolves.toBeUndefined();
  });

  it('checks in with the schedule that creates the monitor', async () => {
    const { alerts, sent } = setup();
    alerts.checkIn({ slug: 'database-backup', crontab: '0 0 * * *', marginMinutes: 720 });
    await alerts.flush();
    const [, item, checkIn] = sent()[0]!;
    expect(item).toEqual({ type: 'check_in' });
    expect(checkIn).toMatchObject({
      monitor_slug: 'database-backup',
      status: 'ok',
      environment: 'production',
      release: '4def67c',
      monitor_config: {
        schedule: { type: 'crontab', value: '0 0 * * *' },
        checkin_margin: 720,
        timezone: 'UTC',
      },
    });
  });

  it('does nothing without a DSN', async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const alerts = new Alerts(null, { environment: 'test', release: null }, fetchImpl);
    alerts.report({ error: new Error('x'), text: 'One' });
    alerts.fromLog([{ context: 'A', err: new Error('x') }, 'Failed'], 50);
    alerts.checkIn({ slug: 'm', crontab: '0 0 * * *', marginMinutes: 5 });
    await alerts.flush();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
