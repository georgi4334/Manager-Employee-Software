import { zodResolver } from '@hookform/resolvers/zod';
import { FEEDBACK_KINDS, FEEDBACK_VISIBILITIES, MAX_FEEDBACK_BODY } from '@intime/contracts';
import { Check, Send } from 'lucide-react';
import { useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useOwnEmployee } from '@/api/employees/get-own-employee';
import { useChart } from '@/api/organization/get-chart';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { useDialogBusy } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useMessages } from '@/hooks/use-messages';
import { cn } from '@/utils/cn';
import { useGiveFeedback } from '../api/give-feedback';
import { useFeedbackErrors } from '../hooks/use-feedback-errors';
import {
  emptyFeedback,
  giveFormSchema,
  toCreateFeedback,
  type GiveFormValues,
} from '../utils/forms';
import { KIND_STYLE, VISIBILITY_ICON } from '../utils/kinds';

/**
 * A choice as a tile: outlined, with the brand edge and a check when picked. `relative` holds the hidden radio in
 * its tile, so the dialog scrolls to the tile that takes the focus.
 */
const CHOICE =
  'group relative flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2 text-sm transition-colors hover:border-primary has-[:checked]:border-primary has-[:checked]:shadow-[inset_0_0_0_1px_var(--primary)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring';
const CHOICE_CHECK = 'invisible size-4 shrink-0 text-primary group-has-[:checked]:visible';

/** Who, praise or constructive, the words, and who may read them. */
export function GiveForm({ onSent }: { onSent: () => void }) {
  const { t } = useTranslation('feedback');
  const messages = useMessages();
  const errors = useFeedbackErrors();
  const give = useGiveFeedback();
  useDialogBusy(give.isPending);
  const chart = useChart();
  const own = useOwnEmployee();
  const form = useForm<GiveFormValues>({
    resolver: zodResolver(giveFormSchema),
    defaultValues: emptyFeedback(),
  });
  const kind = useWatch({ control: form.control, name: 'kind' });
  const hintId = useId();
  const e = form.formState.errors;
  const people = (chart.data?.nodes ?? []).filter((n) => n.id !== own.data?.id);

  return (
    <form
      noValidate
      className="grid gap-5"
      aria-label={t('form.title')}
      onSubmit={form.handleSubmit((v) => give.mutate(toCreateFeedback(v), { onSuccess: onSent }))}
    >
      <Field label={t('form.to')} error={messages.validation(e.toEmployeeId)}>
        {(field) => (
          <Select {...field} {...form.register('toEmployeeId')}>
            <option value="">{t('form.choose')}</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.firstName} {p.lastName}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">{t('form.kind')}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {FEEDBACK_KINDS.map((k) => {
            const { icon: Icon, text } = KIND_STYLE[k];
            return (
              <label key={k} className={CHOICE}>
                <input type="radio" value={k} className="sr-only" {...form.register('kind')} />
                <Icon className={cn('size-5 shrink-0', text)} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{t(`kind.${k}`)}</span>
                  <span className="block">{t(`form.kindHint.${k}`)}</span>
                </span>
                <Check className={CHOICE_CHECK} aria-hidden="true" />
              </label>
            );
          })}
        </div>
      </fieldset>
      <Field label={t('form.body')} error={messages.validation(e.body)}>
        {(field) => (
          <Textarea
            {...field}
            className="min-h-32"
            maxLength={MAX_FEEDBACK_BODY}
            placeholder={t(`form.placeholder.${kind}`)}
            {...form.register('body')}
          />
        )}
      </Field>
      <fieldset className="space-y-1.5" aria-describedby={hintId}>
        <legend className="text-sm font-medium">{t('form.visibility')}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {FEEDBACK_VISIBILITIES.map((v) => {
            const Icon = VISIBILITY_ICON[v];
            return (
              <label key={v} className={CHOICE}>
                <input
                  type="radio"
                  value={v}
                  className="sr-only"
                  {...form.register('visibility')}
                />
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 font-medium">{t(`visibility.${v}`)}</span>
                <Check className={CHOICE_CHECK} aria-hidden="true" />
              </label>
            );
          })}
        </div>
        <p id={hintId} className="text-sm">
          {t('form.visibilityHint')}
        </p>
      </fieldset>
      {give.isError && <Alert tone="danger">{errors.apiError(give.error)}</Alert>}
      <div className="flex justify-end">
        <Button
          type="submit"
          className="w-full sm:w-auto"
          // still on screen while the dialog closes: it must not send twice
          disabled={give.isPending || give.isSuccess}
        >
          <Send className="size-4" aria-hidden="true" />
          {t('form.send')}
        </Button>
      </div>
    </form>
  );
}
