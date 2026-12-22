import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { AppException } from '../common/errors/app-exception.js';
import { parseEnv } from '../config/env.js';
import { DemoSeedService } from '../modules/tenants/demo-seed.service.js';

const USAGE = 'Usage: pnpm --filter @intime/api demo:seed --workspace acme (development only)';

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { workspace: { type: 'string' } } });
  if (!values.workspace) {
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }
  parseEnv(process.env);
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const result = await app.get(DemoSeedService).seed(values.workspace);
    console.log(`Demo data added to ${values.workspace}:`);
    console.table(result);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof AppException
      ? `${error.code}: ${error.message}`
      : error instanceof Error
        ? error.message
        : error,
  );
  process.exitCode = 1;
});
