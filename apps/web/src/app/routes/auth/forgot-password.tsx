import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { paths } from '@/config/paths';
import { useForgotPassword } from '@/features/auth/api/forgot-password';
import { forgotFormSchema, type ForgotFormValues } from '@/features/auth/utils/forms';
import { useMessages } from '@/hooks/use-messages';

export default function ForgotPasswordPage() {
  const { t } = useTranslation('auth');
  const messages = useMessages();
  const form = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotFormSchema),
    defaultValues: { email: '' },
  });
  const request = useForgotPassword();

  return (
    <Card className="space-y-5">
      <div className="space-y-1">
        <CardTitle className="text-xl">{t('forgot.title')}</CardTitle>
        <p className="text-sm text-muted-foreground">{t('forgot.subtitle')}</p>
      </div>

      {request.isError && <Alert tone="danger">{messages.apiError(request.error)}</Alert>}

      {request.isSuccess ? (
        // Same message whether or not the account exists, so this page cannot be used to probe for emails.
        <Alert tone="success">{t('forgot.sent')}</Alert>
      ) : (
        <form
          noValidate
          className="space-y-4"
          onSubmit={form.handleSubmit((values) =>
            request.mutate({ email: forgotFormSchema.parse(values).email }),
          )}
        >
          <Field label={t('forgot.email')} error={messages.validation(form.formState.errors.email)}>
            {(field) => (
              <Input
                {...field}
                type="email"
                autoComplete="username"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                {...form.register('email')}
              />
            )}
          </Field>
          <Button type="submit" className="w-full" disabled={request.isPending}>
            {request.isPending ? t('forgot.submitting') : t('forgot.submit')}
          </Button>
        </form>
      )}

      <p className="text-center text-sm">
        <Link to={paths.login.getHref()} className="font-medium text-primary hover:underline">
          {t('forgot.backToLogin')}
        </Link>
      </p>
    </Card>
  );
}
