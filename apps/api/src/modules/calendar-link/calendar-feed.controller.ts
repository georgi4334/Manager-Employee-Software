import { Controller, Get, Param, Res, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from '../../common/auth/decorators.js';
import { AppException } from '../../common/errors/app-exception.js';
import { CalendarFeedService } from './calendar-feed.service.js';

/**
 * The address other calendars read (docs/adr/0054-calendar-link.md). Public to the guard because nobody is signed in: the
 * secret in the path says whose calendar it is. The request log masks it (`redactUrl`).
 */
@ApiTags('calendar')
@Controller('calendar/feed')
@UseGuards(ThrottlerGuard)
export class CalendarFeedController {
  constructor(private readonly feed: CalendarFeedService) {}

  @Get(':address')
  @Public()
  // Per sender, and generous: Google reads the calendars of many people from a few addresses.
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'A person’s calendar as an iCalendar file, for a live address' })
  async read(@Param('address') address: string, @Res() res: Response): Promise<void> {
    try {
      const file = await this.feed.read(address);
      res
        .set('Content-Type', 'text/calendar; charset=utf-8')
        .set('Content-Disposition', 'attachment; filename="intime.ics"')
        .set('Cache-Control', 'private, no-store')
        .send(file);
    } catch (error) {
      const wait = error instanceof AppException ? error.params?.retryAfter : undefined;
      if (typeof wait === 'number') res.set('Retry-After', String(wait));
      throw error;
    }
  }
}
