import { Module } from '@nestjs/common';
import { ChecklistsController } from './checklists.controller.js';
import { ChecklistsService } from './checklists.service.js';
import { ChecklistsSweep } from './checklists.sweep.js';
import { ChecklistsLifecycle } from './checklists.lifecycle.js';

@Module({
  controllers: [ChecklistsController],
  providers: [ChecklistsService, ChecklistsSweep, ChecklistsLifecycle],
})
export class ChecklistsModule {}
