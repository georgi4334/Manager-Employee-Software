import type { PublicHolidayCountry } from '@intime/contracts';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useEvents } from '@/features/calendar/api/get-events';
import { useLeaveLayer } from '@/features/calendar/api/get-leave-layer';
import { usePublicHolidays } from '@/features/calendar/api/get-public-holidays';
import { yearsIn } from '@/features/calendar/utils/dates';
import {
  itemFromEvent,
  itemFromMeeting,
  type CalendarItem,
  type ItemKind,
} from '@/features/calendar/utils/items';
import { useHolidays } from '@/features/leave/api/get-holidays';
import { useHolidayName, useTypeName } from '@/features/leave/utils/names';
import { useCalendarMeetings } from '@/features/one-on-ones/api/get-calendar-meetings';

/** The short label shown before a holiday's name ('ENG' because GB here means England). */
const COUNTRY_SHORT: Record<PublicHolidayCountry, string> = { BG: 'BG', DE: 'DE', GB: 'ENG' };

/**
 * Everything the calendar shows between two days: events, and on top the read-only layers for 1:1s, leave and holidays
 * (docs/adr/0010-calendar.md, 0052). 1:1s, leave and public holidays are asked for only while their layer is shown.
 */
export function useCalendarItems({
  from,
  to,
  layers,
  countries,
  canSeeLeave,
  canMeet,
}: {
  from: string;
  to: string;
  layers: ReadonlySet<ItemKind>;
  countries: ReadonlySet<PublicHolidayCountry>;
  canSeeLeave: boolean;
  /** Holds 1:1s (`one_on_one.manage`). */
  canMeet: boolean;
}) {
  const { t: tLeave, i18n } = useTranslation('leave');
  const { t: tMeetings } = useTranslation('meetings');
  const language = i18n.resolvedLanguage ?? 'en';
  const typeName = useTypeName();
  const holidayName = useHolidayName();

  const events = useEvents(from, to);
  const meetings = useCalendarMeetings(from, to, canMeet && layers.has('one_on_one'));
  const leave = useLeaveLayer(from, to, canSeeLeave && layers.has('leave'));
  const [firstYear = 0, lastYear = firstYear] = yearsIn(from, to);
  // The workspace's own (HR-defined) days come from the leave endpoint; the national ones from the feed.
  const holidaysA = useHolidays(firstYear, '');
  const holidaysB = useHolidays(lastYear, '');
  const showHolidays = layers.has('holiday');
  const publicHolidays = usePublicHolidays(from, to, language, showHolidays);

  const items = useMemo(() => {
    const list: CalendarItem[] = [];
    for (const event of events.data?.items ?? []) list.push(itemFromEvent(event));
    if (canMeet) {
      for (const meeting of meetings.data ?? []) {
        const name = `${meeting.other.firstName} ${meeting.other.lastName}`;
        list.push(itemFromMeeting(meeting, tMeetings('card.with', { name })));
      }
    }
    if (canSeeLeave) {
      for (const request of leave.data ?? []) {
        list.push({
          key: `leave:${request.id}`,
          kind: 'leave',
          who: `${request.employee.firstName} ${request.employee.lastName}`,
          title: request.leaveType ? typeName(request.leaveType) : tLeave('absent'),
          startDate: request.startDate,
          endDate: request.endDate,
          allDay: true,
          startTime: null,
          endTime: null,
          pending: request.status === 'pending',
        });
      }
    }
    const custom = [
      ...(holidaysA.data ?? []),
      ...(firstYear === lastYear ? [] : (holidaysB.data ?? [])),
    ].filter((holiday) => !holiday.key);
    for (const holiday of custom) {
      if (holiday.date < from || holiday.date > to) continue;
      list.push({
        key: `holiday:custom:${holiday.date}:${holiday.name ?? ''}`,
        kind: 'holiday',
        title: holidayName(holiday),
        startDate: holiday.date,
        endDate: holiday.date,
        allDay: true,
        startTime: null,
        endTime: null,
      });
    }
    for (const holiday of publicHolidays.data?.items ?? []) {
      if (!countries.has(holiday.country)) continue;
      list.push({
        key: `holiday:${holiday.country}:${holiday.date}:${holiday.key ?? holiday.name ?? ''}`,
        kind: 'holiday',
        who: COUNTRY_SHORT[holiday.country],
        title: holiday.name ?? holidayName({ key: holiday.key, name: null, compensates: null }),
        startDate: holiday.date,
        endDate: holiday.endDate,
        allDay: true,
        startTime: null,
        endTime: null,
      });
    }
    return list.filter((item) => layers.has(item.kind));
    // The name helpers change with the language only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    events.data,
    meetings.data,
    leave.data,
    holidaysA.data,
    holidaysB.data,
    publicHolidays.data,
    countries,
    layers,
    canSeeLeave,
    canMeet,
    from,
    to,
    language,
  ]);

  return {
    items,
    loading: events.isPending,
    error: events.error ?? meetings.error ?? leave.error,
    /** The holiday service did not answer; the days come from the built-in list. */
    offline: (publicHolidays.data?.items ?? []).some((h) => h.source === 'builtin'),
  };
}
