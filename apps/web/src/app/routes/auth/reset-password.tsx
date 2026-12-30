import { PASSWORD_MIN_LENGTH, tokenSchema } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { paths } from '@/config/paths';
import { useResetPassword } from '@/features/auth/api/reset-password';
import { InvalidLinkCard } from '@/features/auth/components/invalid-link-card';
import { PasswordForm } from '@/features/auth/components/password-form';
import { useMessages } from '@/hooks/use-messages';
import { isApiError } from '@/lib/api-error';

export default function ResetPasswordPage() {
  const { t } = useTranslation('auth');
  const messages = useMessages();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const reset = useResetPassword();

  const linkRejected =
    !tokenSchema.safeParse(token).success || isApiError(reset.error, 'TOKEN_INVALID');
  if (linkRejected) {
    return (
      <InvalidLinkCard title={t('reset.invalidTitle')}>
        <p className="text-sm text-muted-foreground">{messages.apiCode('TOKEN_INVALID')}</p>
        <Button asChild>
          <Link to={paths.forgotPassword.getHref()}>{t('reset.requestNew')}</Link>
        </Button>
      </InvalidLinkCard>
    );
  }

  if (reset.isSuccess) {
    return (
      <Card className="space-y-4">
        <CardTitle className="text-xl">{t('reset.title')}</CardTitle>
        <Alert tone="success">{t('reset.done')}</Alert>
        <Button asChild className="w-full">
          <Link to={paths.login.getHref()}>{t('reset.signIn')}</Link>
        </Button>
      </Card>
    );
  }

  return (
    <Card className="space-y-5">
      <CardTitle className="text-xl">{t('reset.title')}</CardTitle>
      {reset.isError && <Alert tone="danger">{messages.apiError(reset.error)}</Alert>}
      <PasswordForm
        email=""
        pending={reset.isPending}
        labels={{
          password: t('reset.password'),
          confirm: t('reset.confirm'),
          hint: t('reset.hint', { min: PASSWORD_MIN_LENGTH }),
          submit: t('reset.submit'),
          submitting: t('reset.submitting'),
        }}
        onSubmit={(password) => reset.mutate({ token, password })}
      />
    </Card>
  );
}
