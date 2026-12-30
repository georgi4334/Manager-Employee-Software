import { PanelLeftClose } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useSidebarStore } from '@/stores/sidebar.store';
import { cn } from '@/utils/cn';

/** The desktop side menu as an icon rail (docs/adr/0042-collapsible-sidebar.md); phones have no side menu. */
export function CompactMenuSwitch() {
  const { t } = useTranslation('common');
  const collapsed = useSidebarStore((s) => s.collapsed);
  const toggle = useSidebarStore((s) => s.toggle);
  const hintId = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={collapsed}
      aria-describedby={hintId}
      onClick={toggle}
      className="hidden min-h-11 w-full items-center gap-3 rounded-lg text-left md:flex"
    >
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-sm font-medium">
          <PanelLeftClose className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          {t('account.compactMenu')}
        </span>
        <span id={hintId} className="block pl-6 text-xs text-muted-foreground">
          {t('account.compactMenuHint')}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'relative h-7 w-12 shrink-0 rounded-full border transition-colors',
          collapsed ? 'border-primary bg-primary' : 'border-muted-foreground/60 bg-surface-muted',
        )}
      >
        <span
          className={cn(
            'absolute left-0.5 top-0.5 size-5 rounded-full shadow-card transition-transform',
            collapsed ? 'translate-x-5 bg-primary-foreground' : 'bg-muted-foreground',
          )}
        />
      </span>
    </button>
  );
}
