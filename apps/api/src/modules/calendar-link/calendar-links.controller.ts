import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createCalendarLinkRequestSchema,
  updateCalendarLinkRequestSchema,
  type CalendarLink,
  type CalendarLinkCreated,
  type CalendarLinkList,
  type CreateCalendarLinkRequest,
  type UpdateCalendarLinkRequest,
} from '@intime/contracts';
import { z } from 'zod';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import { CurrentAuth, RequirePermission } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CalendarLinksService } from './calendar-links.service.js';

const idParam = new ZodValidationPipe(z.uuid());

/** A person's own connected calendars; somebody else's do not exist for them. */
@ApiTags('calendar')
@Controller('calendar/links')
@RequirePermission('calendar.manage_own')
export class CalendarLinksController {
  constructor(private readonly links: CalendarLinksService) {}

  @Get()
  @ApiOperation({ summary: 'Your connected calendars, and whether the company allows them' })
  list(@CurrentAuth() actor: RequestAuth): Promise<CalendarLinkList> {
    return this.links.list(actor);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Connect a calendar; the only answer that contains the address' })
  create(
    @CurrentAuth() actor: RequestAuth,
    @Body(new ZodValidationPipe(createCalendarLinkRequestSchema)) body: CreateCalendarLinkRequest,
  ): Promise<CalendarLinkCreated> {
    return this.links.create(actor, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Change what a connected calendar shows' })
  update(
    @CurrentAuth() actor: RequestAuth,
    @Param('id', idParam) id: string,
    @Body(new ZodValidationPipe(updateCalendarLinkRequestSchema)) body: UpdateCalendarLinkRequest,
  ): Promise<CalendarLink> {
    return this.links.update(actor, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Disconnect a calendar: its address stops working at once' })
  remove(@CurrentAuth() actor: RequestAuth, @Param('id', idParam) id: string): Promise<void> {
    return this.links.remove(actor, id);
  }
}
