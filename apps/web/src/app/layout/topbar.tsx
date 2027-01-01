import { CommandPalette } from '@/app/palette/command-palette';
import { Logo } from '@/components/ui/logo';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import { ProfileDrawer } from './profile-drawer';
import { WorkingTime } from './working-time';

/**
 * The header keeps search, working time, notifications and the profile drawer (everything personal is in the drawer).
 * While one of its panels is open it rises above the phone bottom bar (z-30), which would otherwise cover the panel.
 */
export function Topbar() {
  return (
    <header className="sticky top-0 z-10 flex h-16 has-[[data-bell-panel]]:z-40 has-[[data-clock-panel]]:z-40 items-center justify-between bg-background/90 px-4 backdrop-blur-xl md:px-6">
      {/* the narrowest phones have room for the mark only */}
      <Logo className="text-lg max-[359px]:[&>span]:sr-only md:hidden" markClassName="size-8" />
      {/* When room is short the search gives way, never the buttons after it. Below `lg` the panels hang from this
          group: from their own button they would reach under the side menu. */}
      <div className="relative ml-auto flex min-w-0 items-center gap-0.5 sm:gap-1">
        <CommandPalette />
        <WorkingTime />
        <NotificationBell />
        <ProfileDrawer />
      </div>
    </header>
  );
}
