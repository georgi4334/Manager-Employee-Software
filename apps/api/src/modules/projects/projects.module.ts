import { Module } from '@nestjs/common';
import { AssignmentsService } from './assignments.service.js';
import { ClientsService } from './clients.service.js';
import { MilestonesService } from './milestones.service.js';
import { ProjectAccess } from './project-access.service.js';
import { ClientsController, ProjectsController } from './projects.controller.js';
import { TaskAccess } from './task-access.service.js';
import { TaskActivityService } from './task-activity.service.js';
import { TaskActivityController } from './task-activity.controller.js';
import { TasksController } from './tasks.controller.js';
import { TasksService } from './tasks.service.js';
import { ProjectsService } from './projects.service.js';
import { ProjectsLifecycle } from './projects.lifecycle.js';

@Module({
  controllers: [ClientsController, ProjectsController, TasksController, TaskActivityController],
  providers: [
    ProjectAccess,
    ClientsService,
    ProjectsService,
    MilestonesService,
    AssignmentsService,
    TaskAccess,
    TasksService,
    TaskActivityService,
    ProjectsLifecycle,
  ],
  exports: [ProjectAccess, TasksService],
})
export class ProjectsModule {}
