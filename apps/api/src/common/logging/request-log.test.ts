import { Writable } from 'node:stream';
import { ExpressAdapter } from '@nestjs/platform-express';
import type { Express, Response } from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { requestLogOptions } from './request-log.js';

/** Runs one request through the real log and gives back what was written. */
async function logOf(path: string, headers: Record<string, string> = {}): Promise<string> {
  let written = '';
  const stream = new Writable({
    write(chunk, _encoding, done) {
      written += String(chunk);
      done();
    },
  });
  const app = new ExpressAdapter().getInstance<Express>();
  app.use(pinoHttp(requestLogOptions({ LOG_LEVEL: 'info', NODE_ENV: 'test' }, vi.fn()), stream));
  app.get(
    '/api/v1/calendar/feed/:token',
    (_req: unknown, res: Response) => void res.send('BEGIN:VCALENDAR'),
  );
  app.get('/api/v1/employees/:id', (_req: unknown, res: Response) => void res.json({}));
  await request(app).get(path).set(headers);
  await vi.waitFor(() => expect(written).toContain('request completed'));
  return written;
}

describe('requestLogOptions', () => {
  it('never writes the secret of a calendar link', async () => {
    for (const path of [
      '/api/v1/calendar/feed/very-secret-token.ics',
      '/api/v1/calendar/feed/very-secret-token.ics?nocache=1',
      // Express does not care about capitals, so the mask must not either.
      '/api/v1/Calendar/FEED/very-secret-token.ics',
      '/api/v1/calendar/feed/very-secret-token/more',
    ]) {
      const log = await logOf(path);
      expect(log).not.toContain('very-secret');
      expect(log).toMatch(/calendar\/feed\/\[redacted\]/i);
    }
  });

  it('never writes query secrets, credentials or cookies', async () => {
    const log = await logOf('/api/v1/employees/42?token=query-secret', {
      authorization: 'Bearer header-secret',
      cookie: 'intime_access=cookie-secret',
    });
    expect(log).not.toMatch(/query-secret|header-secret|cookie-secret/);
  });

  it('keeps what is needed to find a request', async () => {
    const log = JSON.parse(
      await logOf('/api/v1/employees/42?page=2', { 'x-request-id': 'request-0001' }),
    );
    expect(log.req).toMatchObject({
      id: 'request-0001',
      method: 'GET',
      url: '/api/v1/employees/42?page=2',
    });
  });
});
