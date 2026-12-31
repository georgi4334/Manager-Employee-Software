import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/decorators.js';
import { AppException } from '../../common/errors/app-exception.js';
import { APP_CONFIG } from '../../config/config.module.js';
import type { Env } from '../../config/env.js';
import { HealthService } from './health.service.js';

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthService,
    @Inject(APP_CONFIG) private readonly env: Env,
  ) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness: the process is running (does not touch the database)' })
  live() {
    return { status: 'ok' as const, release: this.env.RELEASE };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness: the API can serve requests (database reachable)' })
  async ready() {
    const database = await this.health.checkDatabase();
    if (database === 'down') {
      throw new AppException('SERVICE_UNAVAILABLE', { message: 'Database is not reachable' });
    }
    // The pipeline waits here until the commit it released answers (docs/adr/0050-safer-releases.md).
    return { status: 'ok' as const, release: this.env.RELEASE, checks: { database } };
  }
}
