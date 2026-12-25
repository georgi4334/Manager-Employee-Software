import { zodResolver } from '@hookform/resolvers/zod';
import {
  EVENT_REMINDER_CHOICES,
  type CalendarEvent,
  addDays,
  daysBetween,
  type CalendarScope,
  type SeriesMode,
} from '@intime/contracts';
import { AlignLeft, Bell, CalendarSearch, MapPin, Repeat } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useMessages } from '@/features/auth/messages';
import { usePermission } from '@/features/auth/permissions';
import { useOwnEmployee } from '@/features/employees/hooks';
import { useTeams } from '@/features/organization/hooks';
import { Alert } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Field } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { Select } from '@/shared/ui/select';
import { SwitchField } from '@/shared/ui/switch-field';
import { Textarea } from '@/shared/ui/textarea';
import { cn } from '@/shared/lib/cn';
import {
  emptyEvent,
  endAfter,
  eventFormSchema,
  eventLength,
  toCreateRequest,
  toUpdateRequest,
  valuesOf,
  type EventFormValues,
} from './forms';
import { useCreateEvent, useUpdateEvent } from './hooks';
import { FindTimePanel } from './FindTimePanel';
import { GuestPicker } from './GuestPicker';
import { RepeatFields } from './RepeatFields';
import { SeriesScope } from './SeriesScope';
import { KIND_DOT } from './kinds';
import { useLengthText } from './length';
import { minutesOf } from './time-grid';
import { useCalendarErrors } from './use-calendar-errors';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** One tap sets how long the event lasts, in minutes. */
const LENGTHS = [15, 30, 60, 90, 120];

/** What most events do without; each opens with its button. */
type Extra = 'repeat' | 'reminder' | 'location' | 'description';
const EXTRAS = [
  ['repeat', Repeat],
  ['reminder', Bell],
  ['location', MapPin],
  ['description', AlignLeft],
] as const;

interface EventFormProps {
  /** Editing this event; creating one when omitted. */
  event?: CalendarEvent;
  defaultDate: string;
  /** What a new event starts with. */
  defaultTimes?: { startTime: string; endTime: string };
  /** Leaves the form: cancelled, or saved when there is no `onSaved`. */
  onDone: () => void;
  onSaved?: () => void;
}

/** Create or change an event. Which scopes and teams are offered is cosmetic; the server decides. */
export function EventForm({ event, defaultDate, defaultTimes, onDone, onSaved }: EventFormProps) {
  const { t } = useTranslation('calendar');
  const messages = useMessages();
  const errors = useCalendarErrors();
  const lengthText = useLengthText();
  const create = useCreateEvent();
  const update = useUpdateEvent(event?.id ?? '');
  const mutation = event ? update : create;
  const canTeam = usePermission('calendar.manage_team_calendars');
  const teamsAll = usePermission('calendar.manage_team_calendars', 'all');
  const canCompany = usePermission('calendar.manage_company_calendar');
  const own = useOwnEmployee();
  const teams = useTeams();
  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: event ? valuesOf(event) : emptyEvent(defaultDate, defaultTimes),
  });
  const [mode, setMode] = useState<SeriesMode>('all');
  const [finding, setFinding] = useState(false);
  const scope = useWatch({ control: form.control, name: 'scope' });
  const guestIds = useWatch({ control: form.control, name: 'attendeeIds' });
  const startDate = useWatch({ control: form.control, name: 'startDate' });
  const allDay = useWatch({ control: form.control, name: 'allDay' });
  const endDate = useWatch({ control: form.control, name: 'endDate' });
  const startTime = useWatch({ control: form.control, name: 'startTime' });
  const endTime = useWatch({ control: form.control, name: 'endTime' });
  const [extras, setExtras] = useState<ReadonlySet<Extra>>(
    () =>
      new Set<Extra>([
        ...(event?.recurrence ? (['repeat'] as const) : []),
        ...(event?.reminderMinutes ? (['reminder'] as const) : []),
        ...(event?.location ? (['location'] as const) : []),
        ...(event?.description ? (['description'] as const) : []),
      ]),
  );
  // The field that was just asked for takes the focus.
  const [asked, setAsked] = useState<Extra | null>(null);
  const element = useRef<HTMLFormElement>(null);
  useEffect(() => {
    // Clear of the docked buttons, which would cover the lower half of a tall field.
    const field = asked && element.current?.querySelector(':focus');
    if (field) field.scrollIntoView?.({ block: 'center' });
  }, [asked]);
  const [otherDay, setOtherDay] = useState(false);
  // The last complete start, so that moving it moves the end along. `length` is what the form gave
  // the event, unknown once the person sets the end.
  const [start, setStart] = useState<{ date: string; time: string; length?: number }>(() => ({
    date: form.getValues('startDate'),
    time: form.getValues('startTime'),
    length: event ? undefined : 60,
  }));
  const fieldErrors = form.formState.errors;

  const scopes: CalendarScope[] = [
    'personal',
    ...(canTeam ? (['team'] as const) : []),
    ...(canCompany ? (['company'] as const) : []),
  ];
  const myTeams = (teams.data ?? []).filter(
    (team) =>
      teamsAll ||
      (own.data &&
        (team.lead?.id === own.data.id || team.members.some((m) => m.id === own.data.id))),
  );

  const set = (values: Partial<EventFormValues>) => {
    for (const [name, value] of Object.entries(values)) {
      form.setValue(name as keyof EventFormValues, value, {
        shouldDirty: true,
        shouldValidate: form.formState.isSubmitted,
      });
    }
  };
  const onStartDate = () => {
    const date = form.getValues('startDate');
    const end = form.getValues('endDate');
    if (!DATE.test(date)) return;
    if (DATE.test(end)) {
      set({ endDate: addDays(date, Math.max(0, daysBetween(start.date, end))) });
    }
    setStart({ ...start, date });
  };
  const onStartTime = () => {
    const time = form.getValues('startTime');
    if (!time) return;
    if (form.getValues('startDate') !== form.getValues('endDate')) {
      setStart({ ...start, time });
      return;
    }
    const length = eventLength(start.time, form.getValues('endTime'), start.length);
    set({ endTime: endAfter(time, length) });
    setStart({ ...start, time, length });
  };
  const onAllDay = () => {
    // An event that was a whole day has no times yet.
    if (form.getValues('allDay') || form.getValues('startTime')) return;
    set({ startTime: '09:00', endTime: '10:00' });
    setStart({ ...start, time: '09:00' });
  };
  const onScope = () => {
    // A field that comes back with the scope must not take the focus again.
    setAsked(null);
    const next = form.getValues('scope');
    // A team left behind in the hidden field would be refused; an only team needs no choice.
    set({ teamId: next === 'team' && myTeams.length === 1 ? (myTeams[0]?.id ?? '') : '' });
  };

  const submit = (v: EventFormValues) => {
    const done = { onSuccess: onSaved ?? onDone };
    if (event) {
      const scoped = mode === 'all' ? undefined : { mode, occurrence: event.occurrenceDate };
      update.mutate({ body: toUpdateRequest(v, event, mode), scope: scoped }, done);
    } else create.mutate(toCreateRequest(v), done);
  };

  const canInvite = scope === 'personal' && (!event || event.isOrganizer);

  const showEndDate = allDay || otherDay || endDate !== startDate || Boolean(fieldErrors.endDate);
  const length =
    startTime && endTime && startDate === endDate ? minutesOf(endTime) - minutesOf(startTime) : 0;
  const offered = EXTRAS.filter(
    ([extra]) =>
      !extras.has(extra) &&
      !(extra === 'repeat' && mode === 'this') &&
      !(extra === 'reminder' && scope === 'company'),
  );

  return (
    <form
      ref={element}
      noValidate
      // Fields that take the focus stop above the docked buttons.
      className="space-y-5 [&_:is(input,select,textarea)]:scroll-mb-28"
      onSubmit={form.handleSubmit(submit)}
      aria-label={event ? t('form.editTitle') : t('form.newTitle')}
    >
      <Field label={t('form.title')} error={messages.validation(fieldErrors.title)}>
        {(field) => (
          <Input
            {...field}
            maxLength={120}
            autoComplete="off"
            data-autofocus={event ? undefined : ''}
            className="min-h-12 text-lg font-semibold md:text-lg"
            {...form.register('title')}
          />
        )}
      </Field>

      {!event && scopes.length > 1 && (
        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium">{t('form.scope')}</legend>
          <div className="flex divide-x divide-border overflow-hidden rounded-md border border-border">
            {scopes.map((s) => (
              <label
                key={s}
                className="flex min-h-11 flex-auto cursor-pointer items-center justify-center gap-2 px-2 text-center text-sm font-medium transition-colors has-[:checked]:bg-accent has-[:checked]:text-accent-foreground has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-ring"
              >
                <input
                  type="radio"
                  value={s}
                  className="sr-only"
                  {...form.register('scope', { onChange: onScope })}
                />
                <span
                  aria-hidden="true"
                  className={cn('size-2.5 shrink-0 rounded-full', KIND_DOT[s])}
                />
                {t(`form.scopes.${s}`)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {!event && scope === 'team' && (
        <Field label={t('form.team')} error={messages.validation(fieldErrors.teamId)}>
          {(field) => (
            <Select {...field} {...form.register('teamId')}>
              <option value="">—</option>
              {myTeams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}

      <div className="space-y-3 border-t border-border pt-3">
        <SwitchField
          label={t('form.allDay')}
          {...form.register('allDay', { onChange: onAllDay })}
        />
        <div className={cn('grid grid-cols-2 gap-3', !allDay && !showEndDate && 'sm:grid-cols-3')}>
          <div className={cn(!showEndDate && 'col-span-2 sm:col-span-1')}>
            <Field label={t('form.startDate')} error={messages.validation(fieldErrors.startDate)}>
              {(field) => (
                <Input
                  {...field}
                  type="date"
                  {...form.register('startDate', { onChange: onStartDate })}
                />
              )}
            </Field>
          </div>
          {showEndDate && (
            <Field label={t('form.endDate')} error={messages.validation(fieldErrors.endDate)}>
              {(field) => <Input {...field} type="date" {...form.register('endDate')} />}
            </Field>
          )}
          {!allDay && (
            <>
              <Field label={t('form.startTime')} error={messages.validation(fieldErrors.startTime)}>
                {(field) => (
                  <Input
                    {...field}
                    type="time"
                    {...form.register('startTime', { onChange: onStartTime })}
                  />
                )}
              </Field>
              <Field label={t('form.endTime')} error={messages.validation(fieldErrors.endTime)}>
                {(field) => (
                  <Input
                    {...field}
                    type="time"
                    {...form.register('endTime', {
                      onChange: () => setStart({ ...start, length: undefined }),
                    })}
                  />
                )}
              </Field>
            </>
          )}
        </div>
        {!allDay && !showEndDate && (
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label={t('form.length')} className="flex flex-wrap gap-2">
              {LENGTHS.map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  aria-pressed={length === minutes}
                  disabled={!startTime}
                  onClick={() => {
                    set({ endTime: endAfter(startTime, minutes) });
                    setStart({ ...start, length: minutes });
                  }}
                  className="min-h-11 rounded-full border border-border px-3 text-sm font-medium hover:bg-accent disabled:opacity-60 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                >
                  {lengthText({ hours: Math.floor(minutes / 60), minutes: minutes % 60 })}
                </button>
              ))}
            </div>
            <Button
              type="button"
              variant="ghost"
              className="px-0 underline-offset-4 hover:bg-transparent hover:underline"
              onClick={() => setOtherDay(true)}
            >
              {t('form.otherDay')}
            </Button>
          </div>
        )}
      </div>

      {canInvite && (
        <div className="space-y-3 border-t border-border pt-4">
          <GuestPicker value={guestIds} onChange={(ids) => set({ attendeeIds: ids })} />
          <Button
            type="button"
            variant="secondary"
            aria-expanded={finding}
            onClick={() => setFinding((open) => !open)}
          >
            <CalendarSearch className="size-4" aria-hidden="true" />
            {t('findTime.open')}
          </Button>
          {finding && (
            <FindTimePanel
              from={startDate}
              guestIds={guestIds}
              onPick={(slot) => {
                set({
                  allDay: false,
                  startDate: slot.date,
                  endDate: slot.date,
                  startTime: slot.startTime,
                  endTime: slot.endTime,
                });
                setStart({ date: slot.date, time: slot.startTime });
                setOtherDay(false);
                setFinding(false);
              }}
            />
          )}
        </div>
      )}

      {event?.recurrence && <SeriesScope value={mode} onChange={setMode} />}
      {extras.has('repeat') && mode !== 'this' && (
        <RepeatFields form={form} autoFocus={asked === 'repeat'} />
      )}
      {extras.has('reminder') && scope !== 'company' && (
        <Field label={t('reminder.label')} hint={t('reminder.hint')}>
          {(field) => (
            <Select {...field} autoFocus={asked === 'reminder'} {...form.register('reminder')}>
              <option value="">{t('reminder.none')}</option>
              {EVENT_REMINDER_CHOICES.map((minutes) => (
                <option key={minutes} value={String(minutes)}>
                  {t(`reminder.choice.${minutes}`)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      {extras.has('location') && (
        <Field label={t('form.location')} error={messages.validation(fieldErrors.location)}>
          {(field) => (
            <Input
              {...field}
              maxLength={200}
              autoComplete="off"
              autoFocus={asked === 'location'}
              {...form.register('location')}
            />
          )}
        </Field>
      )}
      {extras.has('description') && (
        <Field label={t('form.description')} error={messages.validation(fieldErrors.description)}>
          {(field) => (
            <Textarea
              {...field}
              maxLength={1000}
              autoFocus={asked === 'description'}
              {...form.register('description')}
            />
          )}
        </Field>
      )}
      {offered.length > 0 && (
        <div
          role="group"
          aria-label={t('form.more.label')}
          className="flex flex-wrap gap-2 border-t border-border pt-4"
        >
          {offered.map(([extra, Icon]) => (
            <Button
              key={extra}
              type="button"
              variant="secondary"
              onClick={() => {
                setExtras(new Set([...extras, extra]));
                setAsked(extra);
              }}
            >
              <Icon className="size-4" aria-hidden="true" />
              {t(`form.more.${extra}`)}
            </Button>
          ))}
        </div>
      )}
      {mutation.isError && <Alert tone="danger">{errors.apiError(mutation.error)}</Alert>}
      {/* Always in sight: a long form scrolls behind it. */}
      <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 flex flex-wrap justify-end gap-2 border-t border-border bg-surface p-4 md:rounded-b-xl">
        <Button type="button" variant="secondary" onClick={onDone}>
          {t('form.cancel')}
        </Button>
        {/* still on screen while the dialog closes: it must not send twice */}
        <Button type="submit" disabled={mutation.isPending || mutation.isSuccess}>
          {mutation.isPending ? t('form.saving') : event ? t('form.save') : t('form.add')}
        </Button>
      </div>
    </form>
  );
}
