import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRouteError } from 'react-router';
import { PageLoadError } from '@/app/page-loading';
import { CrashMessage } from '@/components/errors/crash-message';
import { Skeleton, SkeletonCard, SkeletonGroup } from '@/components/ui/skeleton';
import { mayReloadItself, reloadItself } from '@/lib/reload';

/** In place of the first page while its script loads; the menu around it is already there. */
export function PageLoading() {
  const { t } = useTranslation('common');
  return (
    <SkeletonGroup label={t('loading')} className="space-y-5">
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-4 lg:grid-cols-2">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </SkeletonGroup>
  );
}

const BAR_AFTER_MS = 150;

/** The old page stays until the next one is loaded; this line says that the click was heard. */
export function RouteProgress() {
  const { t } = useTranslation('common');
  const loading = useNavigation().state === 'loading';
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setShown(true), BAR_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setShown(false);
    };
  }, [loading]);
  return shown ? (
    <div role="status" className="route-progress">
      <span className="sr-only">{t('loading')}</span>
    </div>
  ) : null;
}

/**
 * In place of a page that broke; the menu stays usable and the next page starts fresh. When the page's script is gone
 * because a release replaced it, reloading fetches the new version, so the app does that once on its own.
 */
export function PageError() {
  const missing = useRouteError() instanceof PageLoadError;
  const [reloading] = useState(() => missing && mayReloadItself());
  useEffect(() => {
    if (reloading) reloadItself();
  }, [reloading]);
  if (reloading) return <PageLoading />;
  return <CrashMessage kind={missing ? 'pageLoad' : 'crash'} />;
}
