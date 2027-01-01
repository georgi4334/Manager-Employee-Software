import { zodResolver } from '@hookform/resolvers/zod';
import type { OneOnOnePeople } from '@intime/contracts';
import { CalendarSearch } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { QuickPick } from '@/components/ui/quick-pick';
import { Segment, Segments } from '@/components/ui/segments';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useMessages } from '@/hooks/use-messages';
import { useToday } from '@/hooks/use-today';
import { usePermission } from '@/lib/authorization';
import { useCreateMeeting } from '../api/create-meeting';
import { useMeetingErrors } from '../hooks/use-meeting-errors';
import {
  REPEATS,
  emptySchedule,
  isDate,
  isMinutes,
  scheduleFormSchema,
  toCreateMeeting,
  type ScheduleFormValues,
} from '../utils/forms';
import { FreeTimes } from './free-times';

/** One tap for the usual lengths; any other is typed. */
const LENGTHS = [30, 45, 60];

/** A new 1:1, once or repeating. The same form on the 1:1 page and in the calendar. */
export function ScheduleForm({
  people,
  defaults,
  onDone,
}: {
  people: OneOnOnePeople['items'];
  /** The day picked in the calendar. */
  defaults?: { date: string; time: string };
  onDone: (id: string) => void;
}) {
  const { t } = useTranslation(['meetings', 'calendar']);
  const messages = useMessages();
  const errors = useMeetingErrors();
  const create = useCreateMeeting();
  useDialogBusy(create.isPending);
  const form = useForm<ScheduleFormValues>({
    resolver: zodResolver(scheduleFormSchema),
    defaultValues: {
      ...emptySchedule(),
      ...defaults,
      employeeId: people[0]?.relation === 'report' ? people[0].id : '',
    },
  });
  const today = useToday();
  const canFind = usePermission('calendar.manage_own');
  const [finding, setFinding] = useState(false);
  const findButton = useRef<HTMLButtonElement>(null);
  const [withId, date, length, repeatWeeks] = useWatch({
    control: form.control,
    name: ['employeeId', 'date', 'durationMinutes', 'repeatWeeks'],
  });
  const other = people.find((p) => (p.relation === 'manager' ? '' : p.id) === withId);
  const e = form.formState.errors;
  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-2"
      aria-label={t('form.title')}
      onSubmit={form.handleSubmit((v) =>
        create.mutate(toCreateMeeting(v), { onSuccess: (created) => onDone(created.id) }),
      )}
    >
      <div className="sm:col-span-2">
        <Field label={t('form.with')}>
          {(field) => (
            <Select {...field} {...form.register('employeeId')}>
              {people.map((p) => (
                <option key={p.id} value={p.relation === 'manager' ? '' : p.id}>
                  {p.relation === 'manager'
                    ? t('form.myManager', { name: `${p.firstName} ${p.lastName}` })
                    : `${p.firstName} ${p.lastName}`}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field label={t('form.date')} error={messages.validation(e.date)}>
        {(field) => <Input {...field} type="date" {...form.register('date')} />}
      </Field>
      <Field label={t('form.time')} error={messages.validation(e.time)}>
        {(field) => <Input {...field} type="time" {...form.register('time')} />}
      </Field>
      <Field label={t('form.minutes')} error={messages.validation(e.durationMinutes)}>
        {(field) => <Input {...field} inputMode="numeric" {...form.register('durationMinutes')} />}
      </Field>
      <div
        role="group"
        aria-label={t('form.lengths')}
        className="flex flex-wrap items-start gap-2 sm:pt-[1.625rem]"
      >
        {LENGTHS.map((minutes) => (
          <QuickPick
            key={minutes}
            picked={length.trim() === String(minutes)}
            onClick={() =>
              form.setValue('durationMinutes', String(minutes), {
                shouldDirty: true,
                shouldValidate: true,
              })
            }
          >
            {t('form.lengthOption', { minutes })}
          </QuickPick>
        ))}
      </div>
      {canFind && (
        <div className="space-y-3 sm:col-span-2">
          <Button
            ref={findButton}
            type="button"
            variant="secondary"
            aria-expanded={finding}
            onClick={() => setFinding((shown) => !shown)}
          >
            <CalendarSearch className="size-4" aria-hidden="true" />
            {t('calendar:findTime.open')}
          </Button>
          {finding && other && isMinutes(length) && (
            <FreeTimes
              otherId={other.id}
              from={isDate(date) && date > today ? date : today}
              minutes={Number(length)}
              repeats={repeatWeeks !== ''}
              onPick={(slot) => {
                const picked = { shouldDirty: true, shouldValidate: true };
                form.setValue('date', slot.date, picked);
                form.setValue('time', slot.startTime, picked);
                setFinding(false);
                findButton.current?.focus();
              }}
            />
          )}
        </div>
      )}
      <div className="space-y-1.5 sm:col-span-2">
        <Segments legend={t('repeat.label')}>
          {REPEATS.map((weeks) => (
            <Segment key={weeks} value={weeks} {...form.register('repeatWeeks')}>
              {weeks ? t('repeat.every', { count: Number(weeks) }) : t('repeat.once')}
            </Segment>
          ))}
        </Segments>
        {repeatWeeks && <p className="text-sm text-muted-foreground">{t('repeat.hint')}</p>}
      </div>
      <div className="sm:col-span-2">
        <Field label={t('form.agenda')} error={messages.validation(e.agenda)}>
          {(field) => <Textarea {...field} maxLength={1000} {...form.register('agenda')} />}
        </Field>
      </div>
      {create.isError && (
        <div className="sm:col-span-2">
          <Alert tone="danger">{errors.apiError(create.error)}</Alert>
        </div>
      )}
      <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 flex justify-end border-t border-border bg-surface p-4 sm:col-span-2 md:rounded-b-xl">
        <Button
          type="submit"
          className="w-full sm:w-auto"
          // still on screen while the dialog closes: it must not send twice
          disabled={create.isPending || create.isSuccess}
        >
          {t('form.schedule')}
        </Button>
      </div>
    </form>
  );
}
