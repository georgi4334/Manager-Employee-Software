import { zodResolver } from '@hookform/resolvers/zod';
import type { OneOnOneDetail } from '@intime/contracts';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useMessages } from '@/hooks/use-messages';
import { useUpdateMeeting } from '../api/update-meeting';
import { useMeetingErrors } from '../hooks/use-meeting-errors';
import { valuesOfWhen, type WhenFormValues, whenFormSchema, toUpdateWhen } from '../utils/forms';

export function WhenForm({ meeting, onDone }: { meeting: OneOnOneDetail; onDone: () => void }) {
  const { t } = useTranslation('meetings');
  const messages = useMessages();
  const errors = useMeetingErrors();
  const update = useUpdateMeeting(meeting.id);
  const initial = useMemo(() => valuesOfWhen(meeting), [meeting]);
  const form = useForm<WhenFormValues>({
    resolver: zodResolver(whenFormSchema),
    defaultValues: initial,
  });
  const e = form.formState.errors;
  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-3"
      aria-label={t('when.title')}
      onSubmit={form.handleSubmit((v) => {
        const body = toUpdateWhen(v, initial);
        if (Object.keys(body).length === 0) return onDone();
        update.mutate(body, { onSuccess: onDone });
      })}
    >
      <Field label={t('form.date')} error={messages.validation(e.date)}>
        {(field) => <Input {...field} type="date" {...form.register('date')} />}
      </Field>
      <Field label={t('form.time')} error={messages.validation(e.time)}>
        {(field) => <Input {...field} type="time" {...form.register('time')} />}
      </Field>
      <Field label={t('form.minutes')} error={messages.validation(e.durationMinutes)}>
        {(field) => <Input {...field} inputMode="numeric" {...form.register('durationMinutes')} />}
      </Field>
      {update.isError && (
        <div className="sm:col-span-3">
          <Alert tone="danger">{errors.apiError(update.error)}</Alert>
        </div>
      )}
      <div className="flex gap-2 sm:col-span-3">
        <Button type="submit" disabled={update.isPending}>
          {t('when.save')}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          {t('form.cancel')}
        </Button>
      </div>
    </form>
  );
}
