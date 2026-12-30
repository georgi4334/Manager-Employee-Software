import { CommandPalette } from '@/app/palette/command-palette';
import { Logo } from '@/components/ui/logo';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import { ProfileDrawer } from './profile-drawer';

/**
 * The header keeps search, notifications and the profile drawer (everything personal is in the drawer). While the
 * notification panel is open the header rises above the phone bottom bar (z-30), which would otherwise cover the panel.
 */
export function Topbar() {
  return (
    <header className="sticky top-0 z-10 flex h-16 has-[[data-bell-panel]]:z-40 items-center justify-between bg-background/90 px-4 backdrop-blur-xl md:px-6">
      <Logo className="text-lg md:hidden" markClassName="size-8" />
      <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
        <CommandPalette />
        <NotificationBell />
        <ProfileDrawer />
      </div>
    </header>
  );
}
