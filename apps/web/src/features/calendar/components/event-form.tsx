import { zodResolver } from '@hookform/resolvers/zod';
import type { CalendarEvent, CalendarScope, SeriesMode } from '@intime/contracts';
import { CalendarSearch } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useOwnEmployee } from '@/api/employees/get-own-employee';
import { useTeams } from '@/api/organization/get-teams';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { Segment, Segments } from '@/components/ui/segments';
import { Select } from '@/components/ui/select';
import { useExtraFields } from '@/hooks/use-extra-fields';
import { useMessages } from '@/hooks/use-messages';
import { usePermission } from '@/lib/authorization';
import { cn } from '@/utils/cn';
import { useCreateEvent } from '../api/create-event';
import { useUpdateEvent } from '../api/update-event';
import { useCalendarErrors } from '../hooks/use-calendar-errors';
import { useEventTimes } from '../hooks/use-event-times';
import { usedExtras } from '../utils/extras';
import {
  emptyEvent,
  eventFormSchema,
  toCreateRequest,
  toUpdateRequest,
  valuesOf,
  type EventFormValues,
} from '../utils/forms';
import { KIND_DOT } from '../utils/kinds';
import { EventExtraFields } from './event-extra-fields';
import { EventWhenFields } from './event-when-fields';
import { FindTimePanel } from './find-time-panel';
import { GuestPicker } from './guest-picker';
import { SeriesScope } from './series-scope';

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
  const create = useCreateEvent();
  const update = useUpdateEvent(event?.id ?? '');
  const mutation = event ? update : create;
  useDialogBusy(mutation.isPending);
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
  const element = useRef<HTMLFormElement>(null);
  const extras = useExtraFields(element, () => usedExtras(event));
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
  const times = useEventTimes(form, set, event ? undefined : 60);
  const onScope = () => {
    // A field that comes back with the scope must not take the focus again.
    extras.forget();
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
        <Segments legend={t('form.scope')}>
          {scopes.map((s) => (
            <Segment key={s} value={s} {...form.register('scope', { onChange: onScope })}>
              <span
                aria-hidden="true"
                className={cn('size-2.5 shrink-0 rounded-full', KIND_DOT[s])}
              />
              {t(`form.scopes.${s}`)}
            </Segment>
          ))}
        </Segments>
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

      <EventWhenFields form={form} times={times} />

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
                times.takeSlot(slot);
                setFinding(false);
              }}
            />
          )}
        </div>
      )}

      {event?.recurrence && <SeriesScope value={mode} onChange={setMode} />}
      <EventExtraFields form={form} scope={scope} mode={mode} extras={extras} />
      {mutation.isError && <Alert tone="danger">{errors.apiError(mutation.error)}</Alert>}
      {/* Always in sight: a long form scrolls behind it. */}
      <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 flex flex-wrap justify-end gap-2 border-t border-border bg-surface p-4 md:rounded-b-xl">
        <Button type="button" variant="secondary" disabled={mutation.isPending} onClick={onDone}>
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
