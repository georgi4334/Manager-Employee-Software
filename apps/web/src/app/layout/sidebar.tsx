import { PanelLeftOpen, PanelLeftClose, ArrowUpDown, RotateCcw, Check } from 'lucide-react';
import { useId, useState, useRef, useEffect, Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { GROUP_LABEL } from '@/app/navigation/nav';
import {
  groupNavItems,
  type MovableNavGroup,
  navGroupOrder,
  isDefaultGroupOrder,
} from '@/app/navigation/nav-order';
import { useNavOrderStore } from '@/app/navigation/nav-order.store';
import { useNavItems } from '@/app/navigation/use-nav-items';
import { LogoMark, Logo } from '@/components/ui/logo';
import { useSidebarStore } from '@/stores/sidebar.store';
import { cn } from '@/utils/cn';
import { MenuButton } from './menu-button';
import { Entry } from './sidebar-entry';
import { isMovable, Group } from './sidebar-group';

/**
 * The desktop menu (docs/adr/0037-navigation-groups.md): entries under group headings, Administration set apart at the
 * bottom, and the sections of the open page as indented links under its entry. It can be collapsed to an icon rail
 * (docs/adr/0042-collapsible-sidebar.md): labels stay as accessible names and show as a tooltip on hover and focus.
 */
export function Sidebar() {
  const { t } = useTranslation(['common', 'nav']);
  const collapsed = useSidebarStore((s) => s.collapsed);
  const toggle = useSidebarStore((s) => s.toggle);
  const navId = useId();
  const order = useNavOrderStore((s) => s.order);
  const moveGroup = useNavOrderStore((s) => s.move);
  const resetOrder = useNavOrderStore((s) => s.reset);
  const [arranging, setArranging] = useState(false);
  // Collapsing ends arranging, whoever collapsed the menu (its own button or the switch in the profile drawer).
  if (collapsed && arranging) setArranging(false);
  const [announcement, setAnnouncement] = useState('');
  const editing = arranging && !collapsed;
  const groups = groupNavItems(useNavItems(), order);
  const main = groups.filter((g) => g.group !== 'admin');
  const admin = groups.find((g) => g.group === 'admin');
  const movable = main.map((g) => g.group).filter(isMovable);
  const canArrange = !collapsed && movable.length > 1;
  const arrangeButton = useRef<HTMLButtonElement>(null);
  const doneButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  const aside = useRef<HTMLElement>(null);

  // Starting moves the focus to Done (the button pressed is replaced by move arrows); finishing gives it back.
  useEffect(() => {
    if (editing === wasEditing.current) return;
    wasEditing.current = editing;
    // Only when the focus is in the menu: never pull it out of a dialog that is open above it.
    const active = document.activeElement;
    if (active && active !== document.body && !aside.current?.contains(active)) return;
    (editing ? doneButton : arrangeButton).current?.focus();
  }, [editing]);

  const move = (group: MovableNavGroup, direction: 'up' | 'down') => {
    moveGroup(group, direction, movable);
    const shown = navGroupOrder(useNavOrderStore.getState().order).filter(isMovable);
    const visible = shown.filter((g) => movable.includes(g));
    setAnnouncement(
      t('nav:groupMoved', {
        group: t(`nav:${GROUP_LABEL[group]}`),
        position: visible.indexOf(group) + 1,
        count: visible.length,
      }),
    );
  };
  const reset = () => {
    resetOrder();
    setAnnouncement(t('nav:menuOrderReset'));
  };
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = t(collapsed ? 'common:sidebar.expand' : 'common:sidebar.collapse');
  return (
    <aside
      ref={aside}
      data-collapsed={collapsed ? 'true' : undefined}
      className="hidden bg-sidebar text-sidebar-foreground scrollbar-subtle md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:overflow-y-auto md:overflow-x-hidden"
    >
      <div
        className={cn(
          'flex pb-6 pt-9',
          collapsed ? 'flex-col items-center gap-3 px-3' : 'items-center gap-2 pl-6 pr-3',
        )}
      >
        {collapsed ? (
          <span className="flex">
            <LogoMark />
            <span className="sr-only">{t('common:appName')}</span>
          </span>
        ) : (
          <Logo className="flex-1 gap-3 text-xl" />
        )}
        <button
          type="button"
          onClick={() => {
            setArranging(false);
            toggle();
          }}
          aria-controls={navId}
          title={toggleLabel}
          className="flex size-11 shrink-0 items-center justify-center rounded-xl text-sidebar-muted transition-colors hover:bg-sidebar-border/60 hover:text-sidebar-foreground"
        >
          <ToggleIcon className="size-5" aria-hidden="true" />
          <span className="sr-only">{toggleLabel}</span>
        </button>
      </div>
      <nav
        id={navId}
        aria-label={t('common:mainNavigation')}
        className="flex flex-1 flex-col gap-1 px-3 pb-8"
      >
        {main.map(({ group, items }) =>
          group === 'top' ? (
            <Fragment key={group}>
              <ul className="flex flex-col gap-1">
                {items.map((item) => (
                  <Entry key={item.path} item={item} collapsed={collapsed} />
                ))}
              </ul>
              {editing && (
                <div
                  role="group"
                  aria-labelledby={`${navId}-arranging`}
                  className="mt-3 rounded-xl border border-primary/60 bg-sidebar-border/50 p-2.5"
                >
                  <p
                    id={`${navId}-arranging`}
                    className="flex items-center gap-2 px-1 text-sm font-semibold text-sidebar-foreground"
                  >
                    <ArrowUpDown className="size-4 text-primary" aria-hidden="true" />
                    {t('nav:arranging')}
                  </p>
                  <p className="px-1 pb-2 text-xs text-sidebar-muted">{t('nav:arrangingHint')}</p>
                  <div className="flex gap-2">
                    <MenuButton
                      icon={RotateCcw}
                      label={t('nav:resetMenuOrder')}
                      disabled={isDefaultGroupOrder(order)}
                      onClick={reset}
                      className="flex-1 justify-center px-2 text-xs"
                    />
                    <button
                      ref={doneButton}
                      type="button"
                      aria-expanded={true}
                      onClick={() => setArranging(false)}
                      className="btn-ring flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-2 text-xs font-semibold text-primary-foreground [--btn-bg:var(--primary)] hover:brightness-110"
                    >
                      <Check className="size-4" aria-hidden="true" />
                      {t('nav:arrangeDone')}
                    </button>
                  </div>
                </div>
              )}
            </Fragment>
          ) : (
            <Group
              key={group}
              label={t(`nav:${GROUP_LABEL[group]}`)}
              items={items}
              collapsed={collapsed}
              arrange={
                editing && isMovable(group)
                  ? {
                      first: movable.indexOf(group) === 0,
                      last: movable.indexOf(group) === movable.length - 1,
                      onMove: (direction) => move(group, direction),
                    }
                  : undefined
              }
              trigger={
                canArrange && !editing && group === movable[0] ? (
                  <button
                    ref={arrangeButton}
                    type="button"
                    aria-expanded={false}
                    onClick={() => setArranging(true)}
                    title={t('nav:arrangeMenu')}
                    className="group -my-3 flex size-11 shrink-0 items-center justify-center rounded-xl text-sidebar-muted"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-8 place-items-center rounded-lg border border-sidebar-border bg-sidebar-border/40 transition-colors group-hover:border-primary/70 group-hover:text-sidebar-foreground group-focus-visible:border-primary/70 group-focus-visible:text-sidebar-foreground"
                    >
                      <ArrowUpDown className="size-4" />
                    </span>
                    <span className="sr-only">{t('nav:arrangeMenu')}</span>
                  </button>
                ) : undefined
              }
            />
          ),
        )}
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
        {admin && (
          <div className="mt-auto border-t border-sidebar-border pt-2">
            <Group
              label={t(`nav:${GROUP_LABEL.admin}`)}
              items={admin.items}
              collapsed={collapsed}
            />
          </div>
        )}
      </nav>
    </aside>
  );
}
