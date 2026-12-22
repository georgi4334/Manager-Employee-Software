import { addDays, todayIn, type DashboardWidget } from '@intime/contracts';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAnalytics } from '@/features/analytics/hooks';
import { useCurrentUser } from '@/features/auth/use-auth';
import { SkeletonLines } from '@/shared/ui/skeleton';
import { Muted, WidgetCard } from './ui';

/** Today in the user's time zone. */
export function useToday() {
  const { data: user } = useCurrentUser();
  return todayIn(user?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
}

export function useLang() {
  const { t, i18n } = useTranslation('dashboard');
  return { t, language: i18n.resolvedLanguage ?? 'en' };
}

/** Weeks the analytics-based widgets cover; one period for all of them, so they share one request. */
export const ANALYTICS_WEEKS = 12;

export function useDashboardAnalytics() {
  const today = useToday();
  return useAnalytics(addDays(today, -(ANALYTICS_WEEKS * 7 - 1)), today);
}

/** Shows loading and error states the same way in every widget. */
export function State({
  query,
  children,
}: {
  query: { isPending: boolean; isError: boolean };
  children: ReactNode;
}) {
  const { t } = useTranslation('dashboard');
  if (query.isPending)
    return (
      <>
        <SkeletonLines />
        <span className="sr-only">{t('loading')}</span>
      </>
    );
  if (query.isError) return <Muted>{t('failed')}</Muted>;
  return <>{children}</>;
}

export function Card({
  id,
  icon,
  to,
  children,
}: {
  id: DashboardWidget;
  icon: LucideIcon;
  to?: string;
  children: ReactNode;
}) {
  const { t } = useLang();
  return (
    <WidgetCard title={t(`widgets.${id}.title`)} icon={icon} to={to}>
      {children}
    </WidgetCard>
  );
}
