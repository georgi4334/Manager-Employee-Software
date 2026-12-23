import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  checkInRequestSchema,
  checkOutRequestSchema,
  createRecordRequestSchema,
  dayQuerySchema,
  recordQuerySchema,
  updateRecordRequestSchema,
  type AttendanceDayPage,
  type AttendanceRecord,
  type AttendanceRecordList,
  type AttendanceStatus,
  type CheckInRequest,
  type CheckOutRequest,
  type CreateRecordRequest,
  type DayQuery,
  type Presence,
  type RecordQuery,
  type UpdateRecordRequest,
  autoCheckoutRequestSchema,
  presenceQuerySchema,
  type PresencePage,
  type PresenceQuery,
  type AutoCheckoutRequest,
} from '@intime/contracts';
import { z } from 'zod';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import { Authenticated, CurrentAuth, RequirePermission } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { AttendanceService } from './attendance.service.js';

const idParam = new ZodValidationPipe(z.uuid());

@ApiTags('attendance')
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get('status')
  @RequirePermission('attendance.record')
  @ApiOperation({ summary: 'Your open record and today’s records' })
  status(@CurrentAuth() actor: RequestAuth): Promise<AttendanceStatus> {
    return this.attendance.status(actor);
  }

  @Post('check-in')
  @RequirePermission('attendance.record')
  @ApiOperation({ summary: 'Start working now (the server clock decides the time)' })
  checkIn(
    @CurrentAuth() actor: RequestAuth,
    @Body(new ZodValidationPipe(checkInRequestSchema)) body: CheckInRequest,
  ): Promise<AttendanceRecord> {
    return this.attendance.checkIn(actor, body);
  }

  @Post('check-out')
  @HttpCode(200)
  @RequirePermission('attendance.record')
  @ApiOperation({ summary: 'Stop working now, or at an earlier time of your open record' })
  checkOut(
    @CurrentAuth() actor: RequestAuth,
    @Body(new ZodValidationPipe(checkOutRequestSchema)) body: CheckOutRequest,
  ): Promise<AttendanceRecord> {
    return this.attendance.checkOut(actor, body);
  }

  @Put('auto-checkout')
  @RequirePermission('attendance.record')
  @ApiOperation({
    summary: "Let today's open record check out by itself when the day reaches its target (8 h)",
  })
  setAutoCheckout(
    @CurrentAuth() actor: RequestAuth,
    @Body(new ZodValidationPipe(autoCheckoutRequestSchema)) body: AutoCheckoutRequest,
  ): Promise<AttendanceStatus> {
    return this.attendance.setAutoCheckout(actor, body);
  }

  @Post('records')
  @RequirePermission('attendance.record')
  @ApiOperation({
    summary: 'Type in a period (needs attendance.correct; yourself: last 7 days)',
  })
  create(
    @CurrentAuth() actor: RequestAuth,
    @Body(new ZodValidationPipe(createRecordRequestSchema)) body: CreateRecordRequest,
  ): Promise<AttendanceRecord> {
    return this.attendance.create(actor, body);
  }

  @Patch('records/:id')
  @Authenticated()
  @ApiOperation({
    summary: 'Change a record in your correction scope (your own: last 7 days only)',
  })
  update(
    @CurrentAuth() actor: RequestAuth,
    @Param('id', idParam) id: string,
    @Body(new ZodValidationPipe(updateRecordRequestSchema)) body: UpdateRecordRequest,
  ): Promise<AttendanceRecord> {
    return this.attendance.update(actor, id, body);
  }

  @Delete('records/:id')
  @HttpCode(204)
  @Authenticated()
  @ApiOperation({ summary: 'Delete a record (same rules as changing it)' })
  remove(@CurrentAuth() actor: RequestAuth, @Param('id', idParam) id: string): Promise<void> {
    return this.attendance.remove(actor, id);
  }

  @Get('records')
  @RequirePermission('attendance.view')
  @ApiOperation({ summary: 'Records of the people the caller may see, for a period' })
  list(
    @CurrentAuth() actor: RequestAuth,
    @Query(new ZodValidationPipe(recordQuerySchema)) query: RecordQuery,
  ): Promise<AttendanceRecordList> {
    return this.attendance.list(actor, query);
  }

  @Get('days')
  @RequirePermission('attendance.view')
  @ApiOperation({
    summary:
      'Days of the people the caller may see, grouped and sorted, a page at a time (skip/take) with a summary',
  })
  days(
    @CurrentAuth() actor: RequestAuth,
    @Query(new ZodValidationPipe(dayQuerySchema)) query: DayQuery,
  ): Promise<AttendanceDayPage> {
    return this.attendance.days(actor, query);
  }

  @Get('today/people')
  @RequirePermission('attendance.view')
  @ApiOperation({
    summary: 'Who is in today, sorted and a page at a time, with the count per state',
  })
  todayPage(
    @CurrentAuth() actor: RequestAuth,
    @Query(new ZodValidationPipe(presenceQuerySchema)) query: PresenceQuery,
  ): Promise<PresencePage> {
    return this.attendance.presencePage(actor, query);
  }

  @Get('today')
  @RequirePermission('attendance.view')
  @ApiOperation({ summary: 'Who is working, done, on leave or not recorded today' })
  today(@CurrentAuth() actor: RequestAuth): Promise<Presence> {
    return this.attendance.presence(actor);
  }
}
