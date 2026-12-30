import { zodResolver } from '@hookform/resolvers/zod';
import type { Employee } from '@intime/contracts';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useMessages } from '@/hooks/use-messages';
import { useDeactivateEmployee } from '../api/deactivate-employee';
import { useEmployeeErrors } from '../hooks/use-employee-messages';
import { type DeactivateFormValues, deactivateFormSchema } from '../utils/forms';

export function DeactivatePanel({
  employee,
  name,
  onClose,
}: {
  employee: Employee;
  name: string;
  onClose: () => void;
}) {
  const { t } = useTranslation('employees');
  const messages = useMessages();
  const errors = useEmployeeErrors();
  const deactivate = useDeactivateEmployee(employee.id);
  const form = useForm<DeactivateFormValues>({
    resolver: zodResolver(deactivateFormSchema),
    defaultValues: { terminationDate: '' },
  });

  return (
    <Card className="space-y-3" role="group" aria-label={t('deactivate.title', { name })}>
      <CardTitle>{t('deactivate.title', { name })}</CardTitle>
      <p className="text-sm text-muted-foreground">{t('deactivate.text')}</p>
      <form
        noValidate
        className="space-y-3"
        onSubmit={form.handleSubmit((values) =>
          deactivate.mutate(
            values.terminationDate ? { terminationDate: values.terminationDate } : {},
            { onSuccess: onClose },
          ),
        )}
      >
        <Field
          label={t('deactivate.date')}
          hint={t('deactivate.dateHint')}
          error={messages.validation(form.formState.errors.terminationDate)}
        >
          {(field) => <Input {...field} type="date" {...form.register('terminationDate')} />}
        </Field>
        {deactivate.isError && <Alert tone="danger">{errors.apiError(deactivate.error)}</Alert>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="danger" disabled={deactivate.isPending}>
            {deactivate.isPending ? t('deactivate.working') : t('deactivate.confirm')}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
