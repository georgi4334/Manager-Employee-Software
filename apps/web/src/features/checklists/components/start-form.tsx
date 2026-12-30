import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useChart } from '@/api/organization/get-chart';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { useTemplates } from '../api/get-templates';
import { useStartChecklist } from '../api/start-checklist';
import { useChecklistErrors } from '../hooks/use-checklist-errors';
import { startFormSchema, toStartRequest, type StartFormValues } from '../utils/forms';

/** Starts a checklist from a template for one person; the content of a dialog. */
export function StartForm({
  onCancel,
  onStarted,
}: {
  onCancel: () => void;
  /** With the name of the person it is about. */
  onStarted: (name: string) => void;
}) {
  const { t } = useTranslation('checklists');
  const { t: tv } = useTranslation('errors');
  const errors = useChecklistErrors();
  const chart = useChart();
  const templates = useTemplates();
  const start = useStartChecklist();
  useDialogBusy(start.isPending);
  const form = useForm<StartFormValues>({
    resolver: zodResolver(startFormSchema),
    defaultValues: { employeeId: '', templateId: '', anchorDate: '' },
  });
  const err = (key?: string) =>
    key ? tv(`validation.${key}` as 'validation.required') : undefined;
  const people = [...(chart.data?.nodes ?? [])].sort(
    (a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName),
  );
  const list = templates.data?.items ?? [];
  const fe = form.formState.errors;

  if (templates.isSuccess && list.length === 0)
    return <p className="text-sm">{t('people.noTemplates')}</p>;

  return (
    <form
      noValidate
      className="space-y-4"
      aria-label={t('people.start')}
      onSubmit={form.handleSubmit((values) =>
        start.mutate(toStartRequest(values), {
          onSuccess: ({ employee }) => onStarted(`${employee.firstName} ${employee.lastName}`),
        }),
      )}
    >
      <Field label={t('people.person')} error={err(fe.employeeId?.message)}>
        {(p) => (
          <Select {...p} data-autofocus="" {...form.register('employeeId')}>
            <option value="">{t('people.choose')}</option>
            {people.map((n) => (
              <option key={n.id} value={n.id}>
                {n.firstName} {n.lastName}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t('people.template')} error={err(fe.templateId?.message)}>
        {(p) => (
          <Select {...p} {...form.register('templateId')}>
            <option value="">{t('people.choose')}</option>
            {list.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name} ({t(`kind.${tpl.kind}`)})
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field
        label={t('people.anchorDate')}
        hint={t('people.anchorHint')}
        error={err(fe.anchorDate?.message)}
      >
        {(p) => <Input {...p} type="date" {...form.register('anchorDate')} />}
      </Field>
      {start.isError && <Alert tone="danger">{errors.apiError(start.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={start.isPending} onClick={onCancel}>
          {t('cancel')}
        </Button>
        {/* still on screen while the dialog closes: it must not send twice */}
        <Button type="submit" disabled={start.isPending || start.isSuccess}>
          {t('people.submit')}
        </Button>
      </div>
    </form>
  );
}
