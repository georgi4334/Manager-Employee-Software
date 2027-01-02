import { Body, Controller, Get, HttpCode, Param, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  dateOnlySchema,
  plannedDayRequestSchema,
  teamWeekQuerySchema,
  usualWeekRequestSchema,
  type PlannedDayRequest,
  type TeamWeek,
  type TeamWeekQuery,
  type UsualWeekRequest,
} from '@intime/contracts';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import { Authenticated, CurrentAuth, RequirePermission } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { TeamWeekService } from './team-week.service.js';

@ApiTags('team-week')
@Controller('team-week')
export class TeamWeekController {
  constructor(private readonly service: TeamWeekService) {}

  // Needs one of two permissions, so the service decides (ADR 0056).
  @Get()
  @Authenticated()
  @ApiOperation({ summary: 'Where you and your team plan to work in one week, and who is away' })
  week(
    @CurrentAuth() actor: RequestAuth,
    @Query(new ZodValidationPipe(teamWeekQuerySchema)) query: TeamWeekQuery,
  ): Promise<TeamWeek> {
    return this.service.week(actor, query);
  }

  @Put('usual')
  @HttpCode(204)
  @RequirePermission('attendance.record')
  @ApiOperation({ summary: 'Where you usually work, Monday to Sunday' })
  setUsual(
    @CurrentAuth() actor: RequestAuth,
    @Body(new ZodValidationPipe(usualWeekRequestSchema)) body: UsualWeekRequest,
  ): Promise<void> {
    return this.service.setUsual(actor, body);
  }

  @Put('days/:date')
  @HttpCode(204)
  @RequirePermission('attendance.record')
  @ApiOperation({ summary: 'Where you work on one day; null = as usual' })
  setDay(
    @CurrentAuth() actor: RequestAuth,
    @Param('date', new ZodValidationPipe(dateOnlySchema)) date: string,
    @Body(new ZodValidationPipe(plannedDayRequestSchema)) body: PlannedDayRequest,
  ): Promise<void> {
    return this.service.setDay(actor, date, body);
  }
}
