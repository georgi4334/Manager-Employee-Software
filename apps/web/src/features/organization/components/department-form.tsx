import { zodResolver } from '@hookform/resolvers/zod';
import type { ChartNode, Department } from '@intime/contracts';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDialogBusy } from '@/components/ui/modal';
import { PersonSelect } from '@/components/ui/person-select';
import { Select } from '@/components/ui/select';
import { useMessages } from '@/hooks/use-messages';
import { useCreateDepartment } from '../api/create-department';
import { useUpdateDepartment } from '../api/update-department';
import { useOrgErrors } from '../hooks/use-org-errors';
import {
  departmentFormSchema,
  toDepartmentRequest,
  type DepartmentFormValues,
} from '../utils/forms';

/** Name, parent and head of a department; the content of a dialog. */
export function DepartmentForm({
  department,
  departments,
  people,
  onCancel,
  onSaved,
}: {
  /** Editing this department; adding a new one when omitted. */
  department?: Department;
  departments: Department[];
  people: ChartNode[];
  onCancel: () => void;
  onSaved: (name: string) => void;
}) {
  const { t } = useTranslation('organization');
  const messages = useMessages();
  const errors = useOrgErrors();
  const create = useCreateDepartment();
  const update = useUpdateDepartment(department?.id ?? '');
  const mutation = department ? update : create;
  useDialogBusy(mutation.isPending);
  const form = useForm<DepartmentFormValues>({
    resolver: zodResolver(departmentFormSchema),
    defaultValues: {
      name: department?.name ?? '',
      parentId: department?.parentId ?? '',
      headEmployeeId: department?.head?.id ?? '',
    },
  });

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={form.handleSubmit((values) => {
        const body = toDepartmentRequest(values);
        mutation.mutate(body, { onSuccess: () => onSaved(body.name) });
      })}
    >
      <Field label={t('fields.name')} error={messages.validation(form.formState.errors.name)}>
        {(field) => (
          <Input
            {...field}
            autoComplete="off"
            data-autofocus={department ? undefined : ''}
            {...form.register('name')}
          />
        )}
      </Field>
      <Field label={t('fields.parent')}>
        {(field) => (
          <Select {...field} {...form.register('parentId')}>
            <option value="">{t('none')}</option>
            {departments
              .filter((d) => d.id !== department?.id)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
          </Select>
        )}
      </Field>
      <Field label={t('fields.head')}>
        {(field) => (
          <PersonSelect
            {...field}
            people={people}
            emptyLabel={t('noHead')}
            {...form.register('headEmployeeId')}
          />
        )}
      </Field>
      {mutation.isError && <Alert tone="danger">{errors.apiError(mutation.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={mutation.isPending} onClick={onCancel}>
          {t('actions.cancel')}
        </Button>
        {/* still on screen while the dialog closes: it must not send twice */}
        <Button type="submit" disabled={mutation.isPending || mutation.isSuccess}>
          {mutation.isPending ? t('actions.saving') : t('actions.save')}
        </Button>
      </div>
    </form>
  );
}
