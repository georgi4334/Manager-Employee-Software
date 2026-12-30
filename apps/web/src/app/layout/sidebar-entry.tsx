import { useTranslation } from 'react-i18next';
import { useLocation, NavLink, Link } from 'react-router';
import { InboxBadge } from '@/app/inbox/inbox-badge';
import type { NavItem } from '@/app/navigation/nav';
import { useSectionCounts } from '@/app/navigation/section-counts';
import {
  PAGE_SECTIONS,
  type SectionPage,
  useVisibleSections,
  sectionHref,
} from '@/app/navigation/sections';
import { paths } from '@/config/paths';
import { cn } from '@/utils/cn';
import { useRailTip } from './use-rail-tip';

const entryClass =
  (collapsed: boolean) =>
  ({ isActive }: { isActive: boolean }) =>
    cn(
      'relative flex min-h-11 items-center gap-3 rounded-xl text-sm font-medium transition-[background-color,color,transform] duration-300 ease-[var(--ease-standard)] active:scale-[0.98]',
      collapsed ? 'justify-center px-0' : 'px-3',
      isActive
        ? 'nav-active text-sidebar-foreground'
        : 'text-sidebar-muted hover:bg-sidebar-border/60 hover:text-sidebar-foreground',
    );

export function Entry({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const { t } = useTranslation('nav');
  const { pathname } = useLocation();
  const tip = useRailTip();
  const { path, labelKey, icon: Icon } = item;
  const open =
    path === paths.dashboard.path
      ? pathname === paths.dashboard.path
      : pathname === path || pathname.startsWith(`${path}/`);
  const label = t(labelKey);
  if (collapsed) {
    return (
      <li>
        <NavLink
          to={path}
          end={path === paths.dashboard.path}
          className={entryClass(true)}
          {...tip.handlers}
        >
          <Icon className="size-5" aria-hidden="true" />
          <span className="sr-only">{label}</span>
          {path === paths.inbox.path && (
            <>
              <InboxBadge
                part="number"
                className="absolute right-0.5 top-0.5 min-w-4 px-1 text-[0.625rem] leading-4"
              />
              <InboxBadge part="text" />
            </>
          )}
        </NavLink>
        {tip.render(label)}
      </li>
    );
  }
  return (
    <li>
      <NavLink to={path} end={path === paths.dashboard.path} className={entryClass(false)}>
        <Icon className="size-5" aria-hidden="true" />
        <span className="flex-1">{label}</span>
        {path === paths.inbox.path && <InboxBadge />}
      </NavLink>
      {open && path in PAGE_SECTIONS && (
        <Sections page={path as SectionPage} label={t('sectionsOf', { page: t(labelKey) })} />
      )}
    </li>
  );
}

/** The sections (tabs) of the open page; only when there is more than one, like the page's own tab list. */
function Sections({ page, label }: { page: SectionPage; label: string }) {
  const { t } = useTranslation();
  const { t: tNav } = useTranslation('nav');
  // Section labels live in each page's own namespace (`tabs.<name>`); the key is built from PAGE_SECTIONS.
  const sectionLabel = (ns: string, name: string) =>
    (t as unknown as (key: string) => string)(`${ns}:tabs.${name}`);
  const { pathname, search } = useLocation();
  const names: string[] = useVisibleSections(page);
  const counts = useSectionCounts(page, names.length < 2 ? [] : names);
  if (names.length < 2) return null;
  const { ns, param } = PAGE_SECTIONS[page];
  const first = names[0]!;
  const address = new URLSearchParams(search);
  const chosen = address.get(param);
  // On the page itself the current section is the one in the address (or the first); on a sub-page
  // (e.g. a review) none is current.
  const onPage = pathname === page;
  const current = !onPage ? null : names.includes(chosen ?? '') ? chosen : first;
  return (
    <ul
      aria-label={label}
      className="relative mb-1 ml-[1.3125rem] mt-0.5 flex flex-col gap-px border-l-[1.5px] border-sidebar-border pl-3"
    >
      {names.map((name) => {
        const on = name === current;
        const waiting = counts[name];
        const shown = waiting && waiting.count > 0 ? waiting : null;
        return (
          <li key={name}>
            <Link
              to={sectionHref(page, name, first, onPage ? address : undefined)}
              aria-current={on ? 'page' : undefined}
              className={cn(
                'relative flex min-h-11 items-center rounded-lg px-2.5 text-[0.8125rem] transition-colors duration-200',
                on
                  ? 'bg-sidebar-border/60 text-sidebar-foreground before:absolute before:-left-[0.84rem] before:inset-y-2 before:w-[2.5px] before:rounded-full before:bg-brand'
                  : 'text-sidebar-muted hover:bg-sidebar-border/40 hover:text-sidebar-foreground',
              )}
            >
              <span className="flex-1">{sectionLabel(ns, name)}</span>
              {shown && (
                <>
                  <span
                    aria-hidden="true"
                    className="min-w-6 rounded-full bg-brand px-1.5 text-center text-xs font-bold leading-5 tabular-nums text-sidebar"
                  >
                    {shown.count > 99 ? '99+' : shown.count}
                    {shown.more && shown.count <= 99 ? '+' : ''}
                  </span>
                  <span className="sr-only">
                    {', '}
                    {tNav('waiting', { count: shown.count })}
                  </span>
                </>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
