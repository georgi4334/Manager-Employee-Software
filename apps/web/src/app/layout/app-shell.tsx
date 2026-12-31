import type { CSSProperties } from 'react';
import { Outlet, useLocation } from 'react-router';
import { WorkdayReminderWatcher } from '@/features/attendance/components/workday-reminder-watcher';
import { NotificationToast } from '@/features/notifications/components/notification-toast';
import { useSidebarStore } from '@/stores/sidebar.store';
import { BottomNav } from './bottom-nav';
import { RouteProgress } from './page-states';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';

export function AppShell() {
  const { pathname } = useLocation();
  const collapsed = useSidebarStore((s) => s.collapsed);
  // The menu's width, also read by fixed bars that sit beside it (inbox bulk actions). Never animated (ADR 0032).
  const width = { '--sidebar-w': collapsed ? '4.75rem' : '16rem' } as CSSProperties;
  return (
    <div
      style={width}
      className="min-h-dvh bg-background text-foreground md:grid md:grid-cols-[var(--sidebar-w)_1fr] md:bg-sidebar md:py-3"
    >
      <RouteProgress />
      <Sidebar />
      <div className="glass-canvas flex min-h-dvh min-w-0 flex-col md:min-h-[calc(100dvh-1.5rem)] md:overflow-clip md:rounded-l-3xl">
        <Topbar />
        <main className="flex-1 p-4 pb-24 md:p-6 md:pb-6">
          {/* A new page glides in; the tabs and filters of one page (search params) do not replay it. */}
          <div key={pathname} className="motion-route">
            <Outlet />
          </div>
        </main>
      </div>
      <BottomNav />
      <NotificationToast />
      <WorkdayReminderWatcher />
    </div>
  );
}
