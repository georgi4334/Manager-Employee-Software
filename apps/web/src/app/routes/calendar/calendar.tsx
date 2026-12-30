import {
  addDays,
  PUBLIC_HOLIDAY_COUNTRIES,
  todayIn,
  type PublicHolidayCountry,
} from '@intime/contracts';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { TabList } from '@/components/ui/tabs';
import { BottomToast } from '@/components/ui/toast';
import { useEvents } from '@/features/calendar/api/get-events';
import { useLeaveLayer } from '@/features/calendar/api/get-leave-layer';
import { usePublicHolidays } from '@/features/calendar/api/get-public-holidays';
import { CalendarHeader } from '@/features/calendar/components/calendar-header';
import { DayList } from '@/features/calendar/components/day-list';
import { DayPanel } from '@/features/calendar/components/day-panel';
import { EventDialog } from '@/features/calendar/components/event-dialog';
import { EventForm } from '@/features/calendar/components/event-form';
import { FilterMenu } from '@/features/calendar/components/filter-menu';
import { MonthGrid } from '@/features/calendar/components/month-grid';
import { TimeGrid } from '@/features/calendar/components/time-grid';
import { useCalendarErrors } from '@/features/calendar/hooks/use-calendar-errors';
import { useNowMinutes } from '@/features/calendar/hooks/use-now';
import {
  CALENDAR_VIEWS,
  eachDay,
  firstOfMonth,
  monthOf,
  rangeFor,
  shift,
  yearsIn,
  type CalendarView,
} from '@/features/calendar/utils/dates';
import { suggestedTimes } from '@/features/calendar/utils/forms';
import {
  ITEM_KINDS,
  itemFromEvent,
  type CalendarItem,
  type ItemKind,
} from '@/features/calendar/utils/items';
import { useHolidays } from '@/features/leave/api/get-holidays';
import { useHolidayName, useTypeName } from '@/features/leave/utils/names';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useTimeZone } from '@/hooks/use-today';
import { usePermission } from '@/lib/authorization';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';

/** The short label shown before a holiday's name ('ENG' because GB here means England). */
const COUNTRY_SHORT: Record<PublicHolidayCountry, string> = { BG: 'BG', DE: 'DE', GB: 'ENG' };

/** The grid and the day panel side by side; seven time columns need more room, so the week waits longer. */
const COLUMNS: Record<Exclude<CalendarView, 'agenda'>, string> = {
  month: 'xl:grid-cols-[minmax(0,1fr)_17rem] 2xl:grid-cols-[minmax(0,1fr)_20rem]',
  week: '2xl:grid-cols-[minmax(0,1fr)_20rem]',
  day: 'xl:grid-cols-[minmax(0,1fr)_20rem]',
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isView = (value: string | null): value is CalendarView =>
  CALENDAR_VIEWS.includes(value as CalendarView);

/** Narrow screens start with the agenda, wider ones with the month. */
const defaultView = (): CalendarView =>
  typeof window !== 'undefined' && window.matchMedia?.('(max-width: 767px)').matches
    ? 'agenda'
    : 'month';

export default function CalendarPage() {
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useCalendarErrors();
  const typeName = useTypeName();
  const holidayName = useHolidayName();
  const { t: tLeave } = useTranslation('leave');
  const canSeeLeave = usePermission('leave.view');
  const [params, setParams] = useSearchParams();
  const [layers, setLayers] = useState<ReadonlySet<ItemKind>>(new Set(ITEM_KINDS));
  const [countries, setCountries] = useState<ReadonlySet<PublicHolidayCountry>>(
    new Set(PUBLIC_HOLIDAY_COUNTRIES),
  );
  // The stamp gives every opening a fresh form.
  const [creating, setCreating] = useState({ open: false, stamp: 0 });
  const closeCreating = () => setCreating((current) => ({ ...current, open: false }));
  const [toast, setToast] = useState<number | null>(null);
  const [opened, setOpened] = useState<{ key: string; date: string } | null>(null);

  const zone = useTimeZone();
  const today = todayIn(zone);
  const now = useNowMinutes(zone);
  const wide = useMediaQuery('(min-width: 768px)');
  // Beside the menu seven days have room for titles only on wider screens.
  const titles = useMediaQuery('(min-width: 1024px)');
  const requestedView = params.get('view');
  const view: CalendarView = isView(requestedView) ? requestedView : defaultView();
  const requestedDate = params.get('date');
  const anchor = requestedDate && DATE.test(requestedDate) ? requestedDate : today;
  const requestedDay = params.get('day');
  /** `date` decides what is shown (month, week, …); `day` is only the day picked inside the month. */
  const go = (next: { view?: CalendarView; date?: string; day?: string }) =>
    setParams(
      {
        view: next.view ?? view,
        date: next.date ?? anchor,
        ...(next.day ? { day: next.day } : {}),
      },
      { replace: true },
    );

  const { from, to } = rangeFor(view, anchor);
  const events = useEvents(from, to);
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
    leave.data,
    holidaysA.data,
    holidaysB.data,
    publicHolidays.data,
    countries,
    layers,
    canSeeLeave,
    from,
    to,
    language,
  ]);

  const days = eachDay(from, to);
  const title =
    view === 'month'
      ? formatDay(anchor, language, { month: 'long', year: 'numeric' })
      : view === 'day'
        ? formatDay(anchor, language, { dateStyle: 'full' })
        : `${formatDay(from, language)} – ${formatDay(to, language)}`;
  const toggleCountry = (country: PublicHolidayCountry) =>
    setCountries((current) => {
      const next = new Set(current);
      if (next.has(country)) next.delete(country);
      else next.add(country);
      return next;
    });
  const offline = (publicHolidays.data?.items ?? []).some((h) => h.source === 'builtin');
  const toggle = (kind: ItemKind) =>
    setLayers((current) => {
      const next = new Set(current);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });
  const failed = events.error ?? leave.error;
  // A day of the weeks before or after the month (the grey ones) is picked without turning the page.
  const selected =
    view === 'month' &&
    requestedDay &&
    DATE.test(requestedDay) &&
    requestedDay >= from &&
    requestedDay <= to
      ? requestedDay
      : anchor;
  const openItem = opened ? (items.find((i) => i.key === opened.key) ?? null) : null;
  const open = (item: CalendarItem, date: string) => setOpened({ key: item.key, date });

  const create = () => setCreating({ open: true, stamp: Date.now() });
  const step = (direction: -1 | 1) => {
    const next = addDays(selected, direction);
    // In the week `date` is the picked day itself, so a step past Sunday turns the week.
    go(view === 'month' && next >= from && next <= to ? { day: next } : { date: next });
  };
  const header = (
    <CalendarHeader
      title={title}
      month={view === 'month' ? firstOfMonth(anchor) : null}
      filter={
        <FilterMenu
          kinds={ITEM_KINDS.filter((kind) => kind !== 'leave' || canSeeLeave)}
          layers={layers}
          onToggleLayer={toggle}
          countries={countries}
          onToggleCountry={toggleCountry}
          offline={offline}
        />
      }
      onMonth={(date) => go({ date })}
      onStep={(direction) => go({ date: shift(view, anchor, direction) })}
      onToday={() => go({ date: today })}
    />
  );

  return (
    <div className={cn('mx-auto space-y-4', view === 'agenda' ? 'max-w-6xl' : 'max-w-[90rem]')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <Button aria-haspopup="dialog" onClick={create}>
          <Plus className="size-4" aria-hidden="true" />
          {t('event.new')}
        </Button>
      </div>

      <TabList
        label={t('views.label')}
        tabs={CALENDAR_VIEWS.map((name) => ({ name, label: t(`views.${name}`) }))}
        value={view}
        onChange={(name) => go({ view: name as (typeof CALENDAR_VIEWS)[number], date: selected })}
      />

      {failed && <Alert tone="danger">{errors.apiError(failed)}</Alert>}

      {view === 'agenda' ? (
        <>
          <div className="rounded-xl glass p-3 md:px-5">{header}</div>
          {events.isPending ? (
            <SkeletonGroup label={t('loading')} className="space-y-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </SkeletonGroup>
          ) : (
            <DayList days={days} items={items} today={today} onOpen={open} />
          )}
        </>
      ) : (
        <div className={cn('grid gap-5 rounded-xl glass p-3 md:p-5', COLUMNS[view])}>
          <div className="min-w-0 space-y-4">
            {header}
            {(view === 'week' && titles) || (view === 'day' && wide) ? (
              <TimeGrid
                days={days}
                items={items}
                today={today}
                now={now}
                selected={selected}
                onSelect={(date) => go({ date })}
                onOpen={open}
              />
            ) : (
              // On small screens a day is only its panel, and the week a row of tiles above it.
              view !== 'day' && (
                <MonthGrid
                  days={days}
                  label={title}
                  month={view === 'month' ? monthOf(anchor) : undefined}
                  selected={selected}
                  today={today}
                  items={items}
                  onSelect={(date) => go(view === 'month' ? { day: date } : { date })}
                  onOpen={open}
                  wide={titles}
                />
              )
            )}
          </div>
          <DayPanel
            date={selected}
            items={items}
            loading={events.isPending}
            beside={view === 'week' ? '2xl' : 'xl'}
            onStep={view === 'day' ? undefined : step}
            onOpen={open}
            onAdd={create}
          />
        </div>
      )}

      <EventDialog
        item={openItem}
        date={opened?.date ?? selected}
        onClose={() => setOpened(null)}
      />
      <Modal open={creating.open} onClose={closeCreating} title={t('form.newTitle')}>
        <EventForm
          key={creating.stamp}
          defaultDate={selected}
          defaultTimes={suggestedTimes(selected, today, now)}
          onDone={closeCreating}
          onSaved={() => {
            closeCreating();
            setToast(Date.now());
          }}
        />
      </Modal>
      <BottomToast
        message={toast === null ? null : t('event.added')}
        stamp={toast ?? 0}
        dismissLabel={t('event.dismiss')}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}
