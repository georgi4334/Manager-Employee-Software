import { Module } from '@nestjs/common';
import { OneOnOnesController } from './one-on-ones.controller.js';
import { OneOnOnesService } from './one-on-ones.service.js';
import { OneOnOnesLifecycle } from './one-on-ones.lifecycle.js';

@Module({
  controllers: [OneOnOnesController],
  providers: [OneOnOnesService, OneOnOnesLifecycle],
})
export class OneOnOnesModule {}
