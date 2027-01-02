import { zodResolver } from '@hookform/resolvers/zod';
import { MAX_REQUEST_TEXT } from '@intime/contracts';
import { Send } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { useDialogBusy } from '@/components/ui/modal';
import { QuickPick } from '@/components/ui/quick-pick';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useMessages } from '@/hooks/use-messages';
import { useCreateRequest } from '../api/create-request';
import { useRequestOptions } from '../api/get-request-options';
import { useKindName } from '../hooks/use-kind-name';
import { useRequestErrors } from '../hooks/use-request-errors';
import { requestFormSchema, toCreateRequest, type RequestFormValues } from '../utils/forms';
import { KIND_ICON } from '../utils/kinds';

/** What, and a few words; it says who will take care of it before it is sent. The content of a dialog. */
export function RequestForm({ onCancel, onSent }: { onCancel: () => void; onSent: () => void }) {
  const { t } = useTranslation('requests');
  const messages = useMessages();
  const errors = useRequestErrors();
  const kindName = useKindName();
  const options = useRequestOptions();
  const create = useCreateRequest();
  useDialogBusy(create.isPending);
  const form = useForm<RequestFormValues>({
    resolver: zodResolver(requestFormSchema),
    defaultValues: { kindId: '', body: '' },
  });
  const { errors: fe, isSubmitted } = form.formState;
  const kindId = useWatch({ control: form.control, name: 'kindId' });

  if (options.isPending)
    return (
      <SkeletonGroup label={t('loading')} className="space-y-4">
        <Skeleton className="h-11 w-4/5" />
        <Skeleton className="h-24 w-full" />
      </SkeletonGroup>
    );
  if (options.isError) return <Alert tone="danger">{errors.apiError(options.error)}</Alert>;
  const kinds = options.data.items;
  if (kinds.length === 0) return <p className="text-sm">{t('form.noKinds')}</p>;
  const picked = kinds.find(({ id }) => id === kindId);
  const kindError = messages.validation(fe.kindId);

  return (
    <form
      noValidate
      className="space-y-5"
      aria-label={t('new')}
      onSubmit={form.handleSubmit((values) =>
        create.mutate(toCreateRequest(values), { onSuccess: onSent }),
      )}
    >
      <fieldset className="space-y-2" aria-describedby={kindError ? 'kind-error' : undefined}>
        <legend className="text-sm font-medium">{t('form.kind')}</legend>
        <div className="flex flex-wrap gap-2">
          {kinds.map((kind) => {
            const Icon = KIND_ICON[kind.key ?? 'own'];
            return (
              <QuickPick
                key={kind.id}
                picked={kindId === kind.id}
                onClick={() => {
                  form.setValue('kindId', kind.id, { shouldValidate: isSubmitted });
                  form.setFocus('body');
                }}
              >
                <span className="flex items-center gap-1.5">
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="[overflow-wrap:anywhere]">{kindName(kind)}</span>
                </span>
              </QuickPick>
            );
          })}
        </div>
        {kindError && (
          <p id="kind-error" role="alert" className="text-sm text-danger">
            {kindError}
          </p>
        )}
        <p aria-live="polite" className="text-sm text-muted-foreground empty:hidden">
          {picked &&
            t('form.goesTo', {
              name: picked.goesTo
                ? `${picked.goesTo.firstName} ${picked.goesTo.lastName}`
                : t('hr'),
            })}
        </p>
      </fieldset>
      <Field label={t('form.body')} hint={t('form.noHealth')} error={messages.validation(fe.body)}>
        {(field) => <Textarea {...field} maxLength={MAX_REQUEST_TEXT} {...form.register('body')} />}
      </Field>
      {create.isError && <Alert tone="danger">{errors.apiError(create.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={create.isPending} onClick={onCancel}>
          {t('cancel')}
        </Button>
        {/* still on screen while the dialog closes: it must not send twice */}
        <Button type="submit" disabled={create.isPending || create.isSuccess}>
          <Send className="size-4" aria-hidden="true" />
          {t('form.send')}
        </Button>
      </div>
    </form>
  );
}
