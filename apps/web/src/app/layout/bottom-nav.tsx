import { Menu, X } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { InboxBadge } from '@/app/inbox/inbox-badge';
import { GROUP_LABEL } from '@/app/navigation/nav';
import { groupNavItems } from '@/app/navigation/nav-order';
import { useNavOrderStore } from '@/app/navigation/nav-order.store';
import { useNavItems } from '@/app/navigation/use-nav-items';
import { paths } from '@/config/paths';
import { usePresence } from '@/hooks/use-presence';
import { cn } from '@/utils/cn';

export function BottomNav() {
  const { t } = useTranslation(['common', 'nav']);
  const items = useNavItems();
  const groupOrder = useNavOrderStore((s) => s.order);
  const moreItems = items.filter((item) => !item.primary);
  const [menuOpen, setMenuOpen] = useState(false);
  const presence = usePresence(menuOpen);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors duration-300 active:scale-95',
      isActive ? 'text-brand' : 'text-sidebar-muted',
    );

  return (
    <div className="md:hidden">
      <nav
        aria-label={t('common:mobileNavigation')}
        className="fixed inset-x-0 bottom-0 z-30 flex rounded-t-3xl border-t border-sidebar-border bg-sidebar pb-[env(safe-area-inset-bottom)]"
      >
        {items
          .filter((item) => item.primary)
          .map(({ path, labelKey, shortLabelKey, icon: Icon }) => (
            <NavLink key={path} to={path} end={path === paths.dashboard.path} className={linkClass}>
              <span className="relative">
                <Icon className="size-5" aria-hidden="true" />
                {path === paths.inbox.path && (
                  <span className="absolute -right-3.5 -top-2">
                    <InboxBadge part="number" />
                  </span>
                )}
              </span>
              <span className="max-w-full truncate px-1">
                {t(`nav:${shortLabelKey ?? labelKey}`)}
              </span>
              {path === paths.inbox.path && <InboxBadge part="text" />}
            </NavLink>
          ))}
        {moreItems.length > 0 && (
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="more-menu"
            onClick={() => setMenuOpen((open) => !open)}
            className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-sidebar-muted"
          >
            <span className="relative size-5">
              <Menu
                className={cn(
                  'absolute inset-0 size-5 transition-[opacity,transform] duration-300 ease-[var(--ease-ios)]',
                  menuOpen && 'rotate-90 opacity-0',
                )}
                aria-hidden="true"
              />
              <X
                className={cn(
                  'absolute inset-0 size-5 transition-[opacity,transform] duration-300 ease-[var(--ease-ios)]',
                  !menuOpen && '-rotate-90 opacity-0',
                )}
                aria-hidden="true"
              />
            </span>
            <span>{t('common:more')}</span>
          </button>
        )}
      </nav>

      {presence.mounted && moreItems.length > 0 && (
        <>
          <div
            aria-hidden="true"
            data-state={presence.state}
            className="motion-fade scrim fixed inset-0 z-20"
            onClick={() => setMenuOpen(false)}
          />
          <div
            id="more-menu"
            role="dialog"
            aria-modal="true"
            aria-label={t('common:moreNavigation')}
            data-state={presence.state}
            className="motion-sheet-up fixed inset-x-0 bottom-14 z-20 rounded-t-3xl border-t border-border bg-surface p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-card"
          >
            <div className="max-h-[70dvh] space-y-3 overflow-y-auto">
              {groupNavItems(moreItems, groupOrder).map(({ group, items: entries }) => (
                <section
                  key={group}
                  aria-label={group === 'top' ? undefined : t(`nav:${GROUP_LABEL[group]}`)}
                >
                  {group !== 'top' && (
                    <h2 className="px-1 pb-1.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted-foreground">
                      {t(`nav:${GROUP_LABEL[group]}`)}
                    </h2>
                  )}
                  <ul className="motion-stagger grid grid-cols-3 gap-2">
                    {entries.map(({ path, labelKey, icon: Icon }, index) => (
                      <li key={path} style={{ '--i': index } as CSSProperties}>
                        <NavLink
                          to={path}
                          onClick={() => setMenuOpen(false)}
                          className={({ isActive }) =>
                            cn(
                              'flex min-h-17 flex-col items-center justify-center gap-1.5 rounded-xl border px-1 py-2 text-center text-xs font-medium transition-colors active:bg-surface-muted',
                              isActive
                                ? 'border-primary bg-accent text-accent-foreground'
                                : 'border-border hover:bg-surface-muted',
                            )
                          }
                        >
                          <Icon className="size-5 text-primary" aria-hidden="true" />
                          <span className="max-w-full break-words">{t(`nav:${labelKey}`)}</span>
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
