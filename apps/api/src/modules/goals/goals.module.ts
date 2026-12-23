import { Module } from '@nestjs/common';
import { GoalsController } from './goals.controller.js';
import { GoalsService } from './goals.service.js';
import { GoalsLifecycle } from './goals.lifecycle.js';

@Module({
  controllers: [GoalsController],
  providers: [GoalsService, GoalsLifecycle],
  exports: [GoalsService],
})
export class GoalsModule {}
