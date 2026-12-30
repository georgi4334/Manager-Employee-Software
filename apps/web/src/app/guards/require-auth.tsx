import { useTranslation } from 'react-i18next';
import { Navigate, Outlet, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Splash } from '@/components/ui/splash';
import { paths } from '@/config/paths';
import { useCurrentUser } from '@/lib/auth';

export function FullPageMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background p-4">{children}</div>
  );
}

/** Routes inside require a signed-in user; everyone else is sent to the login page and back afterwards. */
export function RequireAuth() {
  const { t } = useTranslation('common');
  const location = useLocation();
  const { data: user, isPending, isError, refetch } = useCurrentUser();

  if (isPending) {
    return <Splash />;
  }

  if (isError) {
    return (
      <FullPageMessage>
        <Card className="max-w-sm space-y-3 text-center">
          <CardTitle>{t('connectionProblemTitle')}</CardTitle>
          <p className="text-sm text-muted-foreground">{t('connectionProblemText')}</p>
          <Button onClick={() => void refetch()}>{t('retry')}</Button>
        </Card>
      </FullPageMessage>
    );
  }

  if (!user) {
    // A redirect draws nothing for a frame; the boot screen stays until the login page is there.
    return (
      <>
        <Splash />
        <Navigate
          to={paths.login.getHref()}
          replace
          state={{ from: `${location.pathname}${location.search}` }}
        />
      </>
    );
  }
  return <Outlet />;
}
