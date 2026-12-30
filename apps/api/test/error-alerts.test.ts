import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Logger } from 'nestjs-pino';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Public } from '../src/common/auth/decorators.js';
import { AppException } from '../src/common/errors/app-exception.js';
import { Alerts } from '../src/infrastructure/alerts/alerts.js';
import { createTestApp, testEnv } from './helpers.js';

@Controller('alert-probe')
class AlertProbeController {
  @Public()
  @Post(':name')
  fail(@Param('name') name: string, @Body() body: { email: string }): never {
    throw Object.assign(new RangeError(`No room for ${name} <${body.email}>`), { code: 'P2010' });
  }

  @Public()
  @Get('expected')
  refuse(): never {
    throw new AppException('CONFLICT', { message: 'Expected' });
  }
}

/** From a failing request to what leaves the server (docs/adr/0048-backups-and-error-alerts.md). */
describe('error alerts of the running API', () => {
  let app: NestExpressApplication;
  const fetchImpl = vi.fn<typeof fetch>(async () => new Response('{}'));
  const alerts = new Alerts(
    { key: 'k', host: 'o1.ingest.de.sentry.io', projectId: '1' },
    { environment: 'test', release: null },
    fetchImpl,
  );

  beforeAll(async () => {
    app = await createTestApp({
      env: testEnv({ LOG_LEVEL: 'error' }),
      prisma: { $queryRaw: vi.fn(), $disconnect: vi.fn() },
      controllers: [AlertProbeController],
      providers: [{ provide: Alerts, useValue: alerts }],
    });
    app.useLogger(app.get(Logger));
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    fetchImpl.mockClear();
  });

  it('sends one alert for an unexpected error, with the route and request id and nothing personal', async () => {
    const answer = await request(app.getHttpServer())
      .post('/api/v1/alert-probe/Maria')
      .set('x-request-id', 'request-0001')
      .send({ email: 'maria@acme.eu' })
      .expect(500);
    expect(answer.body.error.requestId).toBe('request-0001');
    await alerts.flush();

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const body = String(fetchImpl.mock.calls[0]![1]!.body);
    expect(JSON.parse(body.split('\n')[2]!)).toMatchObject({
      logger: 'AllExceptionsFilter',
      tags: {
        request_id: 'request-0001',
        route: 'POST /api/v1/alert-probe/:name',
        code: 'P2010',
      },
      exception: { values: [{ type: 'RangeError', value: 'Unhandled error' }] },
    });
    expect(body).not.toMatch(/maria|acme|no room/i);
  });

  it('says nothing about an expected refusal', async () => {
    await request(app.getHttpServer()).get('/api/v1/alert-probe/expected').expect(409);
    await alerts.flush();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
