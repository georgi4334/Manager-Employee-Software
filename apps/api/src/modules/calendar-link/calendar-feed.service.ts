import { Inject, Injectable } from '@nestjs/common';
import {
  addDays,
  MAX_CALENDAR_RANGE_DAYS,
  todayIn,
  yearOf,
  type CalendarLinkPart,
} from '@intime/contracts';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import { AppException } from '../../common/errors/app-exception.js';
import { notFound } from '../../common/errors/app-errors.js';
import { APP_CONFIG } from '../../config/config.module.js';
import type { Env } from '../../config/env.js';
import { resolveEmailLocale } from '../../infrastructure/mail/templates.js';
import { TenantContext, type TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../../infrastructure/tenancy/tenant-db.service.js';
import { sha256 } from '../auth/crypto.js';
import { CalendarService } from '../calendar/calendar.service.js';
import { LeaveRequestsService } from '../leave/leave-requests.service.js';
import { LeaveSettingsService } from '../leave/leave-settings.service.js';
import { OneOnOnesService } from '../one-on-ones/one-on-ones.service.js';
import { PermissionsService } from '../roles/permissions.service.js';
import {
  dayOffEntries,
  eventEntries,
  leaveEntries,
  meetingEntries,
  nearest,
  type FeedView,
} from './feed-entries.js';
import { FeedLimiter } from './feed-limiter.js';
import { icsFile, type IcsEntry } from './ics.js';
import { LinkLookupService, type FoundLink } from './link-lookup.service.js';

const DAYS_BACK = 92;
const DAYS_AHEAD = 366;
const MAX_ENTRIES = 2000;
/** 256 random bits, as `randomToken` writes them; the ending only helps other programs to recognise the file. */
const ADDRESS = /^([\w-]{43})(?:\.ics)?$/;

/**
 * The file behind a calendar link (docs/adr/0054-calendar-link.md). Nobody is signed in: the address says whose calendar it
 * is, and everything is then read as that person, with their permissions of this moment.
 */
@Injectable()
export class CalendarFeedService {
  constructor(
    @Inject(APP_CONFIG) private readonly env: Env,
    private readonly lookup: LinkLookupService,
    private readonly limiter: FeedLimiter,
    private readonly context: TenantContext,
    private readonly db: TenantDb,
    private readonly permissions: PermissionsService,
    private readonly calendar: CalendarService,
    private readonly leave: LeaveRequestsService,
    private readonly leaveSettings: LeaveSettingsService,
    private readonly meetings: OneOnOnesService,
  ) {}

  /** Every address that is not a live one gets the same answer, whatever the reason. */
  async read(address: string, now = new Date()): Promise<string> {
    const secret = ADDRESS.exec(address)?.[1];
    if (!secret) throw notFound('Calendar');
    const tokenHash = sha256(secret);
    const wait = this.limiter.take(tokenHash);
    if (wait !== null) {
      throw new AppException('RATE_LIMITED', {
        message: 'This calendar was read too often',
        params: { retryAfter: wait },
      });
    }
    const found = await this.lookup.byHash(tokenHash);
    if (!found) throw notFound('Calendar');
    return this.context.run(found.tenantId, () => this.db.tx((tx) => this.build(tx, found, now)));
  }

  private async build(tx: TenantTx, link: FoundLink, now: Date): Promise<string> {
    const row = await tx.calendarLink.findFirst({
      where: { id: link.id, userId: link.userId, user: { status: 'active' } },
      select: {
        parts: true,
        user: {
          select: { locale: true, employee: { select: { id: true, country: true, status: true } } },
        },
        tenant: {
          select: { calendarLinksEnabled: true, defaultTimezone: true, defaultLocale: true },
        },
      },
    });
    if (!row?.tenant.calendarLinksEnabled) throw notFound('Calendar');
    const access = await this.permissions.forUser(tx, link.userId);
    if (!access.permissions['calendar.manage_own']) throw notFound('Calendar');

    // As the guard does it for somebody signed in. There is no session; only signing out would ask for one.
    const actor: RequestAuth = {
      userId: link.userId,
      tenantId: link.tenantId,
      sessionId: link.id,
      ...access,
    };
    const today = todayIn(row.tenant.defaultTimezone, now);
    const range = { from: addDays(today, -DAYS_BACK), to: addDays(today, DAYS_AHEAD) };
    const view: FeedView = {
      zone: row.tenant.defaultTimezone,
      locale: resolveEmailLocale(row.user.locale, row.tenant.defaultLocale),
      web: this.env.WEB_APP_URL.replace(/\/$/, ''),
    };
    const employee = row.user.employee?.status === 'active' ? row.user.employee : null;
    const has = (part: CalendarLinkPart) => row.parts.includes(part);

    const entries: IcsEntry[] = [];
    if (has('events')) {
      // In pieces as long as the page asks for: the limits of the calendar are made for those, and a longer period
      // would quietly lose what is furthest ahead.
      for (let from = range.from; from <= range.to; from = addDays(from, MAX_CALENDAR_RANGE_DAYS)) {
        const last = addDays(from, MAX_CALENDAR_RANGE_DAYS - 1);
        const piece = { from, to: last < range.to ? last : range.to };
        const { items } = await this.calendar.list(actor, piece, { ownTeamsOnly: true });
        entries.push(...eventEntries(items, view));
      }
    }
    if (has('leave') && employee && access.permissions['leave.view']) {
      const { items } = await this.leave.list(actor, {
        ...range,
        employeeId: employee.id,
        status: 'approved',
        page: 1,
        pageSize: 100,
      });
      entries.push(...leaveEntries(items, view));
    }
    if (has('meetings') && employee && access.permissions['one_on_one.manage']) {
      entries.push(...meetingEntries((await this.meetings.calendar(actor, range)).items, view));
    }
    if (has('days_off')) {
      const country =
        employee?.country ?? (await this.leaveSettings.settings(tx)).defaultCountry ?? null;
      for (let year = yearOf(range.from); year <= yearOf(range.to); year++) {
        const days = await this.leaveSettings.holidays(tx, country, year);
        entries.push(...dayOffEntries(days, range, view));
      }
    }
    // updateMany: the person may disconnect it at this very moment.
    await tx.calendarLink.updateMany({ where: { id: link.id }, data: { lastReadAt: now } });
    return icsFile(nearest(entries, MAX_ENTRIES, today), now);
  }
}
