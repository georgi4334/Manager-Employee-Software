import { zodResolver } from '@hookform/resolvers/zod';
import type { OneOnOnePeople } from '@intime/contracts';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { QuickPick } from '@/components/ui/quick-pick';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useMessages } from '@/hooks/use-messages';
import { useCreateMeeting } from '../api/create-meeting';
import { useMeetingErrors } from '../hooks/use-meeting-errors';
import {
  emptySchedule,
  scheduleFormSchema,
  toCreateMeeting,
  type ScheduleFormValues,
} from '../utils/forms';

/** One tap for the usual lengths; any other is typed. */
const LENGTHS = [30, 45, 60];

export function ScheduleForm({
  people,
  onDone,
}: {
  people: OneOnOnePeople['items'];
  onDone: (id: string) => void;
}) {
  const { t } = useTranslation('meetings');
  const messages = useMessages();
  const errors = useMeetingErrors();
  const create = useCreateMeeting();
  useDialogBusy(create.isPending);
  const form = useForm<ScheduleFormValues>({
    resolver: zodResolver(scheduleFormSchema),
    defaultValues: {
      ...emptySchedule(),
      employeeId: people[0]?.relation === 'report' ? people[0].id : '',
    },
  });
  const length = useWatch({ control: form.control, name: 'durationMinutes' });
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
      <div className="flex justify-end sm:col-span-2">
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
