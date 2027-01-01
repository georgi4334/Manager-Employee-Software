import { zodResolver } from '@hookform/resolvers/zod';
import type { OneOnOneDetail } from '@intime/contracts';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { useMessages } from '@/hooks/use-messages';
import { useUpdateMeeting } from '../api/update-meeting';
import { useMeetingErrors } from '../hooks/use-meeting-errors';
import {
  valuesOfNotes,
  type NotesFormValues,
  notesFormSchema,
  toUpdateNotes,
} from '../utils/forms';

export function NotesForm({
  meeting,
  saved,
  onSaved,
}: {
  meeting: OneOnOneDetail;
  /** Kept by the page: saving refreshes the meeting, which remounts this form. */
  saved: boolean;
  onSaved: (saved: boolean) => void;
}) {
  const { t } = useTranslation('meetings');
  const messages = useMessages();
  const errors = useMeetingErrors();
  const update = useUpdateMeeting(meeting.id);
  const initial = useMemo(() => valuesOfNotes(meeting), [meeting]);
  const form = useForm<NotesFormValues>({
    resolver: zodResolver(notesFormSchema),
    defaultValues: initial,
  });
  const e = form.formState.errors;
  return (
    <form
      noValidate
      className="space-y-4"
      aria-label={t('notes.title')}
      onSubmit={form.handleSubmit((v) => {
        const body = toUpdateNotes(v, initial);
        if (Object.keys(body).length === 0) return;
        onSaved(false);
        update.mutate({ body }, { onSuccess: () => onSaved(true) });
      })}
    >
      <Field label={t('notes.agenda')} error={messages.validation(e.agenda)}>
        {(field) => <Textarea {...field} maxLength={1000} {...form.register('agenda')} />}
      </Field>
      <Field
        label={t('notes.shared')}
        hint={t('notes.sharedHint')}
        error={messages.validation(e.sharedNotes)}
      >
        {(field) => <Textarea {...field} maxLength={2000} {...form.register('sharedNotes')} />}
      </Field>
      <Field
        label={t('notes.private')}
        hint={t('notes.privateHint')}
        error={messages.validation(e.privateNotes)}
      >
        {(field) => <Textarea {...field} maxLength={2000} {...form.register('privateNotes')} />}
      </Field>
      {update.isError && <Alert tone="danger">{errors.apiError(update.error)}</Alert>}
      {saved && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('notes.saved')}
        </p>
      )}
      <Button type="submit" disabled={update.isPending}>
        {t('notes.save')}
      </Button>
    </form>
  );
}
