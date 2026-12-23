import { Injectable, type OnModuleInit } from '@nestjs/common';
import { SweepRegistry } from '../notifications/sweep.js';
import { remindChecklists } from './checklist-reminders.js';

/** The checklists' part of the hourly sweep: a step due today or tomorrow is reminded once (ADR 0040). */
@Injectable()
export class ChecklistsSweep implements OnModuleInit {
  constructor(private readonly sweep: SweepRegistry) {}

  onModuleInit(): void {
    this.sweep.register({
      name: 'checklists',
      run: (tx, workspace) =>
        remindChecklists(tx, workspace.tenantId, workspace.now, (reminder) =>
          workspace.queue('checklist.due', reminder),
        ),
    });
  }
}
