import { zodResolver } from '@hookform/resolvers/zod';
import { CHECKLIST_RESPONSIBLES, type ChecklistItem } from '@intime/contracts';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useChart } from '@/api/organization/get-chart';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToday } from '@/hooks/use-today';
import { useAddItem } from '../api/add-item';
import { useUpdateItem } from '../api/update-item';
import { useChecklistErrors } from '../hooks/use-checklist-errors';
import { itemFormSchema, toCreateItem, toUpdateItem, type ItemFormValues } from '../utils/forms';

/** A step of a checklist: what, who and by when; the content of a dialog. */
export function ItemForm({
  checklistId,
  item,
  onCancel,
  onSaved,
}: {
  checklistId: string;
  /** Editing this step; adding a new one when omitted. */
  item?: ChecklistItem;
  onCancel: () => void;
  onSaved: (title: string) => void;
}) {
  const { t } = useTranslation('checklists');
  const { t: tv } = useTranslation('errors');
  const errors = useChecklistErrors();
  const chart = useChart();
  const add = useAddItem(checklistId);
  const update = useUpdateItem(checklistId);
  const mutation = item ? update : add;
  useDialogBusy(mutation.isPending);
  const today = useToday();
  const form = useForm<ItemFormValues>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: item
      ? {
          title: item.title,
          description: item.description ?? '',
          responsible: item.responsible,
          dueDate: item.dueDate,
          assigneeEmployeeId: item.assignee?.id ?? '',
        }
      : { title: '', description: '', responsible: 'hr', dueDate: today, assigneeEmployeeId: '' },
  });
  const err = (key?: string) =>
    key ? tv(`validation.${key}` as 'validation.required') : undefined;
  const people = [...(chart.data?.nodes ?? [])].sort(
    (a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName),
  );
  const fe = form.formState.errors;

  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-2"
      aria-label={item ? t('detail.edit', { title: item.title }) : t('detail.add')}
      onSubmit={form.handleSubmit((values) => {
        const onSuccess = () => onSaved(values.title.trim());
        if (item) update.mutate({ itemId: item.id, body: toUpdateItem(values) }, { onSuccess });
        else add.mutate(toCreateItem(values), { onSuccess });
      })}
    >
      <div className="sm:col-span-2">
        <Field label={t('detail.title')} error={err(fe.title?.message)}>
          {(p) => (
            <Input {...p} data-autofocus={item ? undefined : ''} {...form.register('title')} />
          )}
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label={t('detail.description')} error={err(fe.description?.message)}>
          {(p) => <Textarea {...p} rows={2} {...form.register('description')} />}
        </Field>
      </div>
      <Field label={t('detail.responsible')}>
        {(p) => (
          <Select {...p} {...form.register('responsible')}>
            {CHECKLIST_RESPONSIBLES.map((r) => (
              <option key={r} value={r}>
                {t(`responsible.${r}`)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t('detail.dueDate')} error={err(fe.dueDate?.message)}>
        {(p) => <Input {...p} type="date" {...form.register('dueDate')} />}
      </Field>
      <div className="sm:col-span-2">
        <Field label={t('detail.assignee')}>
          {(p) => (
            <Select {...p} {...form.register('assigneeEmployeeId')}>
              <option value="">{item ? t('hrGroup') : t('detail.assigneeAuto')}</option>
              {people.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.firstName} {n.lastName}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      {mutation.isError && (
        <div className="sm:col-span-2">
          <Alert tone="danger">{errors.apiError(mutation.error)}</Alert>
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
        <Button variant="secondary" disabled={mutation.isPending} onClick={onCancel}>
          {t('cancel')}
        </Button>
        {/* still on screen while the dialog closes: it must not send twice */}
        <Button type="submit" disabled={mutation.isPending || mutation.isSuccess}>
          {t('save')}
        </Button>
      </div>
    </form>
  );
}
