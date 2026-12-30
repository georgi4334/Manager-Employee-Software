import { Global, Module } from '@nestjs/common';
import { APP_CONFIG } from '../../config/config.module.js';
import type { Env } from '../../config/env.js';
import { Alerts } from './alerts.js';

@Global()
@Module({
  providers: [
    {
      provide: Alerts,
      inject: [APP_CONFIG],
      useFactory: (env: Env) =>
        new Alerts(env.SENTRY, { environment: env.NODE_ENV, release: env.RELEASE }),
    },
  ],
  exports: [Alerts],
})
export class AlertsModule {}
