import { zodResolver } from '@hookform/resolvers/zod';
import { MAX_REQUEST_TEXT, type RequestItem } from '@intime/contracts';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Modal, useDialogBusy } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { useMessages } from '@/hooks/use-messages';
import { useDecideRequest } from '../api/decide-request';
import { useRequestErrors } from '../hooks/use-request-errors';
import { answerFormSchema, type AnswerFormValues } from '../utils/forms';

export type Decision = 'approved' | 'declined';
export interface Deciding {
  request: RequestItem;
  decision: Decision;
}

/** Approve (an answer if there is something to say) or decline (always with an answer). */
export function DecideDialog({
  open,
  deciding,
  onClose,
  onDecided,
}: {
  open: boolean;
  /** What is decided; it stays while the dialog closes. */
  deciding: Deciding | null;
  onClose: () => void;
  onDecided: (text: string) => void;
}) {
  const { t } = useTranslation('requests');
  if (!deciding) return null;
  const { request, decision } = deciding;
  const name = `${request.employee.firstName} ${request.employee.lastName}`;
  return (
    <Modal open={open} onClose={onClose} title={t(`decide.${decision}`, { name })}>
      <p className="whitespace-pre-line break-words rounded-lg border border-border bg-surface-muted px-3 py-2 text-sm">
        {request.body}
      </p>
      <AnswerForm
        key={`${request.id}-${decision}`}
        {...deciding}
        onCancel={onClose}
        onDecided={() => onDecided(t(`said.${decision}`, { name }))}
      />
    </Modal>
  );
}

function AnswerForm({
  request,
  decision,
  onCancel,
  onDecided,
}: Deciding & { onCancel: () => void; onDecided: () => void }) {
  const { t } = useTranslation('requests');
  const messages = useMessages();
  const errors = useRequestErrors();
  const decide = useDecideRequest();
  useDialogBusy(decide.isPending);
  const form = useForm<AnswerFormValues>({
    resolver: zodResolver(answerFormSchema(decision)),
    defaultValues: { answer: '' },
  });
  const declining = decision === 'declined';
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(({ answer }) =>
        decide.mutate(
          { id: request.id, body: { decision, answer: answer.trim() || null } },
          { onSuccess: onDecided },
        ),
      )}
    >
      <Field
        label={t(declining ? 'decide.answer' : 'decide.answerOptional')}
        error={messages.validation(form.formState.errors.answer)}
      >
        {(field) => (
          <Textarea
            {...field}
            data-autofocus=""
            maxLength={MAX_REQUEST_TEXT}
            {...form.register('answer')}
          />
        )}
      </Field>
      {decide.isError && <Alert tone="danger">{errors.apiError(decide.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={decide.isPending} onClick={onCancel}>
          {t('cancel')}
        </Button>
        <Button
          type="submit"
          variant={declining ? 'danger' : 'primary'}
          // still on screen while the dialog closes: it must not send twice
          disabled={decide.isPending || decide.isSuccess}
        >
          {t(declining ? 'card.decline' : 'card.approve')}
        </Button>
      </div>
    </form>
  );
}
