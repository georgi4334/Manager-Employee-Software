import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { configureApp } from './app.factory.js';
import { AppModule } from './app.module.js';
import { APP_CONFIG } from './config/config.module.js';
import { parseEnv, type Env } from './config/env.js';
import { reportFatal } from './infrastructure/alerts/report-fatal.js';

// Node would print the error and end the process; the same, with an alert first (docs/adr/0048). An unhandled rejection
// arrives here too.
process.on('uncaughtException', (error) => {
  console.error(error);
  void reportFatal(error, 'The API stopped on an unexpected error').finally(() => process.exit(1));
});

async function bootstrap(): Promise<void> {
  // Fail fast with a readable message (no Nest stack trace) when configuration is invalid.
  parseEnv(process.env);

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    // Nest would end the process itself, before the alert below.
    abortOnError: false,
  });
  app.useLogger(app.get(Logger));

  const env = app.get<Env>(APP_CONFIG);
  configureApp(app, env);

  await app.listen(env.PORT, '0.0.0.0');
}

bootstrap().catch(async (error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  await reportFatal(error, 'The API could not start');
  process.exit(1);
});
