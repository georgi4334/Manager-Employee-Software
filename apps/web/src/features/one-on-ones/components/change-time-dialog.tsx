import { zodResolver } from '@hookform/resolvers/zod';
import type { OneOnOneDetail, OneOnOneMode } from '@intime/contracts';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal, useDialogBusy } from '@/components/ui/modal';
import { useMessages } from '@/hooks/use-messages';
import { useUpdateMeeting } from '../api/update-meeting';
import { useMeetingErrors } from '../hooks/use-meeting-errors';
import { valuesOfWhen, type WhenFormValues, whenFormSchema, toUpdateWhen } from '../utils/forms';
import { SeriesChoice } from './series-choice';

interface ChangeTimeProps {
  meeting: OneOnOneDetail;
  onClose: () => void;
}

/** A new date, time or length; for a repeating 1:1 also for all later ones. */
export function ChangeTimeDialog({ open, ...props }: ChangeTimeProps & { open: boolean }) {
  const { t } = useTranslation('meetings');
  const { other } = props.meeting;
  return (
    <Modal
      open={open}
      onClose={props.onClose}
      title={t('when.title')}
      subtitle={t('card.with', { name: `${other.firstName} ${other.lastName}` })}
    >
      <ChangeTimeForm {...props} />
    </Modal>
  );
}

function ChangeTimeForm({ meeting, onClose }: ChangeTimeProps) {
  const { t } = useTranslation('meetings');
  const messages = useMessages();
  const errors = useMeetingErrors();
  const update = useUpdateMeeting(meeting.id);
  useDialogBusy(update.isPending);
  const [mode, setMode] = useState<OneOnOneMode>('this');
  const initial = useMemo(() => valuesOfWhen(meeting), [meeting]);
  const form = useForm<WhenFormValues>({
    resolver: zodResolver(whenFormSchema),
    defaultValues: initial,
  });
  const e = form.formState.errors;
  const repeats = meeting.repeatWeeks !== null && meeting.status === 'scheduled';
  return (
    <form
      noValidate
      className="space-y-4"
      aria-label={t('when.title')}
      onSubmit={form.handleSubmit((v) => {
        const body = toUpdateWhen(v, initial);
        if (Object.keys(body).length === 0) return onClose();
        update.mutate({ body, mode: repeats ? mode : 'this' }, { onSuccess: onClose });
      })}
    >
      {repeats && <SeriesChoice value={mode} onChange={setMode} hint={t('series.moveHint')} />}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1">
          <Field label={t('form.date')} error={messages.validation(e.date)}>
            {(field) => <Input {...field} type="date" {...form.register('date')} />}
          </Field>
        </div>
        <Field label={t('form.time')} error={messages.validation(e.time)}>
          {(field) => <Input {...field} type="time" {...form.register('time')} />}
        </Field>
        <Field label={t('form.minutes')} error={messages.validation(e.durationMinutes)}>
          {(field) => (
            <Input {...field} inputMode="numeric" {...form.register('durationMinutes')} />
          )}
        </Field>
      </div>
      {update.isError && <Alert tone="danger">{errors.apiError(update.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" disabled={update.isPending} onClick={onClose}>
          {t('form.cancel')}
        </Button>
        {/* still on screen while the dialog closes: it must not send twice */}
        <Button type="submit" disabled={update.isPending || update.isSuccess}>
          {t('when.save')}
        </Button>
      </div>
    </form>
  );
}
