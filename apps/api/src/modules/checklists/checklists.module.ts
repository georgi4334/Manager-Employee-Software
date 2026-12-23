import { Module } from '@nestjs/common';
import { ChecklistsController } from './checklists.controller.js';
import { ChecklistsService } from './checklists.service.js';
import { ChecklistsSweep } from './checklists.sweep.js';

@Module({
  controllers: [ChecklistsController],
  providers: [ChecklistsService, ChecklistsSweep],
  // The hire and offboarding hooks.
  exports: [ChecklistsService],
})
export class ChecklistsModule {}
