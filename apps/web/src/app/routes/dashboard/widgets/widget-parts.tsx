import { addDays, type DashboardWidget, type TaskStatus } from '@intime/contracts';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useTasks } from '@/api/tasks/get-tasks';
import { SkeletonLines } from '@/components/ui/skeleton';
import { useAnalytics } from '@/features/analytics/api/get-analytics';
import { Muted, WidgetCard } from '@/features/dashboard/components/ui';
import { useToday } from '@/hooks/use-today';

/** How many tasks have a status (everyone's in scope, or only mine): one-row page, read the total. */
export function useTaskTotal(status: TaskStatus, mine = false) {
  return useTasks({ projectId: '', mine, status, type: 'all', q: '', page: 1, pageSize: 1 });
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
