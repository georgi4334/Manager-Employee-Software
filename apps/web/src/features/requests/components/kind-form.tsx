import { zodResolver } from '@hookform/resolvers/zod';
import { MAX_REQUEST_KIND_NAME, REQUEST_HANDLERS, type RequestKind } from '@intime/contracts';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useChart } from '@/api/organization/get-chart';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { PersonSelect } from '@/components/ui/person-select';
import { Segment, Segments } from '@/components/ui/segments';
import { useMessages } from '@/hooks/use-messages';
import { useCreateRequestKind } from '../api/create-request-kind';
import { useUpdateRequestKind } from '../api/update-request-kind';
import { useRequestErrors } from '../hooks/use-request-errors';
import {
  kindFormSchema,
  kindValues,
  toCreateKind,
  toUpdateKind,
  type KindFormValues,
} from '../utils/forms';

/** The name of a kind and who takes care of it, for a new one or an existing one. The content of a dialog. */
export function KindForm({
  kind,
  onCancel,
  onSaved,
}: {
  kind?: RequestKind;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation('requests');
  const messages = useMessages();
  const errors = useRequestErrors();
  const chart = useChart();
  const create = useCreateRequestKind();
  const update = useUpdateRequestKind();
  const sending = create.isPending || update.isPending;
  const error = create.error ?? update.error;
  useDialogBusy(sending);
  const key = kind?.key ?? null;
  const form = useForm<KindFormValues>({
    resolver: zodResolver(kindFormSchema(key === null)),
    defaultValues: kindValues(kind),
  });
  const fe = form.formState.errors;
  const handler = useWatch({ control: form.control, name: 'handler' });
  const people = [...(chart.data?.nodes ?? [])].sort(
    (a, b) => a.firstName.localeCompare(b.firstName) || a.lastName.localeCompare(b.lastName),
  );
  return (
    <form
      noValidate
      className="space-y-5"
      aria-label={t(kind ? 'kinds.editTitle' : 'kinds.add')}
      onSubmit={form.handleSubmit((values) =>
        kind
          ? update.mutate(
              { id: kind.id, body: toUpdateKind(values, kind.isActive) },
              { onSuccess: onSaved },
            )
          : create.mutate(toCreateKind(values), { onSuccess: onSaved }),
      )}
    >
      <Field label={t('kinds.name')} error={messages.validation(fe.name)}>
        {(field) => (
          <Input
            {...field}
            data-autofocus=""
            maxLength={MAX_REQUEST_KIND_NAME}
            autoComplete="off"
            placeholder={key ? t(`kind.${key}`) : undefined}
            {...form.register('name')}
          />
        )}
      </Field>
      <Segments legend={t('kinds.handler')}>
        {REQUEST_HANDLERS.map((value) => (
          <Segment key={value} value={value} {...form.register('handler')}>
            {t(`handler.${value}`)}
          </Segment>
        ))}
      </Segments>
      {/* Once the people are there: a select filled before its options would show none. */}
      {handler === 'person' && !chart.isPending && (
        <Field label={t('kinds.person')} error={messages.validation(fe.handlerEmployeeId)}>
          {(field) => (
            <PersonSelect
              {...field}
              people={people}
              emptyLabel={t('kinds.choose')}
              {...form.register('handlerEmployeeId')}
            />
          )}
        </Field>
      )}
      {error && <Alert tone="danger">{errors.apiError(error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={sending} onClick={onCancel}>
          {t('cancel')}
        </Button>
        {/* still on screen while the dialog closes: it must not send twice */}
        <Button type="submit" disabled={sending || create.isSuccess || update.isSuccess}>
          {t(kind ? 'kinds.save' : 'kinds.addButton')}
        </Button>
      </div>
    </form>
  );
}
