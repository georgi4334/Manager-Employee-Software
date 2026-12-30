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
import { useInviteEmployee } from '../api/invite-employee';
import { useEmployeeErrors } from '../hooks/use-employee-messages';
import { type InviteFormValues, inviteFormSchema } from '../utils/forms';

export function InvitePanel({
  employee,
  name,
  onDone,
}: {
  employee: Employee;
  name: string;
  onDone: (message: string) => void;
}) {
  const { t } = useTranslation('employees');
  const messages = useMessages();
  const errors = useEmployeeErrors();
  const invite = useInviteEmployee(employee.id);
  const resend = employee.profile?.accountStatus === 'invited';
  const form = useForm<InviteFormValues>({
    resolver: zodResolver(inviteFormSchema),
    defaultValues: { email: employee.email ?? '' },
  });

  const send = (values: InviteFormValues) =>
    invite.mutate(resend ? {} : { email: values.email }, {
      onSuccess: () => onDone(t('invite.sent')),
    });

  return (
    <Card className="space-y-3">
      <CardTitle>{t('invite.title', { name })}</CardTitle>
      <form noValidate className="space-y-3" onSubmit={form.handleSubmit(send)}>
        <Field
          label={t('invite.email')}
          hint={t('invite.hint')}
          error={messages.validation(form.formState.errors.email)}
        >
          {(field) => (
            <Input
              {...field}
              type="email"
              autoComplete="off"
              readOnly={resend}
              {...form.register('email')}
            />
          )}
        </Field>
        {invite.isError && <Alert tone="danger">{errors.apiError(invite.error)}</Alert>}
        <Button type="submit" disabled={invite.isPending}>
          {invite.isPending ? t('invite.sending') : t('invite.send')}
        </Button>
      </form>
    </Card>
  );
}
