import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useMessages } from '@/hooks/use-messages';
import { useCheckIn } from '../api/check-in-goal';
import { useGoalErrors } from '../hooks/use-goal-errors';
import { type CheckInFormValues, checkInFormSchema, toCheckIn } from '../utils/forms';

export function CheckIn({ goalId }: { goalId: string }) {
  const { t } = useTranslation('goals');
  const messages = useMessages();
  const errors = useGoalErrors();
  const checkIn = useCheckIn(goalId);
  const form = useForm<CheckInFormValues>({
    resolver: zodResolver(checkInFormSchema),
    defaultValues: { comment: '' },
  });
  return (
    <form
      noValidate
      className="space-y-3"
      aria-label={t('checkIn.title')}
      onSubmit={form.handleSubmit((v) =>
        checkIn.mutate(toCheckIn(v), { onSuccess: () => form.reset({ comment: '' }) }),
      )}
    >
      <Field
        label={t('checkIn.comment')}
        error={messages.validation(form.formState.errors.comment)}
      >
        {(field) => (
          <Input {...field} maxLength={500} autoComplete="off" {...form.register('comment')} />
        )}
      </Field>
      {checkIn.isError && <Alert tone="danger">{errors.apiError(checkIn.error)}</Alert>}
      <Button type="submit" disabled={checkIn.isPending}>
        {t('checkIn.save')}
      </Button>
    </form>
  );
}
