import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { AppError } from '@/components/errors/app-error';
import { WakingUpBanner } from '@/components/layouts/waking-up-banner';
import { setSessionExpiredHandler } from '@/lib/api-client';
import { clearSession } from '@/lib/auth';
import { createQueryClient } from '@/lib/react-query';

export function AppProvider({
  children,
  client: given,
}: {
  children: ReactNode;
  client?: QueryClient;
}) {
  const [created] = useState(createQueryClient);
  const client = given ?? created;

  // When the API says the session is gone and cannot be refreshed, forget the user: the route guard
  // then sends them to the login page.
  useEffect(() => {
    setSessionExpiredHandler(() => clearSession(client));
    return () => setSessionExpiredHandler(undefined);
  }, [client]);

  return (
    <ErrorBoundary FallbackComponent={AppError}>
      <QueryClientProvider client={client}>
        <WakingUpBanner />
        {children}
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
