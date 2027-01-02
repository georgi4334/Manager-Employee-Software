import { Module } from '@nestjs/common';
import { LeaveModule } from '../leave/leave.module.js';
import { SchedulesModule } from '../schedules/schedules.module.js';
import { TeamWeekController } from './team-week.controller.js';
import { TeamWeekLifecycle } from './team-week.lifecycle.js';
import { TeamWeekService } from './team-week.service.js';
import { TeamWeekSweep } from './team-week.sweep.js';

@Module({
  imports: [LeaveModule, SchedulesModule],
  controllers: [TeamWeekController],
  providers: [TeamWeekService, TeamWeekLifecycle, TeamWeekSweep],
})
export class TeamWeekModule {}
