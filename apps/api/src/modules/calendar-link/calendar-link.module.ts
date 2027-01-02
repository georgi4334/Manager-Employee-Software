import { Module } from '@nestjs/common';
import { CalendarModule } from '../calendar/calendar.module.js';
import { LeaveModule } from '../leave/leave.module.js';
import { OneOnOnesModule } from '../one-on-ones/one-on-ones.module.js';
import { CalendarFeedController } from './calendar-feed.controller.js';
import { CalendarFeedService } from './calendar-feed.service.js';
import { CalendarLinkLifecycle } from './calendar-link.lifecycle.js';
import { CalendarLinksController } from './calendar-links.controller.js';
import { CalendarLinksService } from './calendar-links.service.js';
import { FeedLimiter } from './feed-limiter.js';
import { LinkLookupService } from './link-lookup.service.js';

@Module({
  imports: [CalendarModule, LeaveModule, OneOnOnesModule],
  controllers: [CalendarLinksController, CalendarFeedController],
  providers: [
    CalendarLinksService,
    CalendarFeedService,
    LinkLookupService,
    CalendarLinkLifecycle,
    { provide: FeedLimiter, useFactory: () => new FeedLimiter() },
  ],
})
export class CalendarLinkModule {}
