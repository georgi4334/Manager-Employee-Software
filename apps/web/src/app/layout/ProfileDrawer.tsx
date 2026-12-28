import {
  Archive,
  Bell,
  Building2,
  CalendarOff,
  ChevronDown,
  ChevronRight,
  Languages,
  LogOut,
  Monitor,
  Moon,
  Palette,
  PanelLeftClose,
  ScrollText,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { GrantedPermissions } from '@intime/contracts';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { userHasPermission, type PermissionRequirement } from '@/features/auth/permissions';
import { useCurrentUser, useSignOut } from '@/features/auth/use-auth';
import { LanguageSwitcher } from '@/shared/components/LanguageSwitcher';
import { cn } from '@/shared/lib/cn';
import { usePresence } from '@/shared/lib/motion';
import { useSidebarStore } from '@/shared/stores/sidebar.store';
import { useThemeStore, type ThemePreference } from '@/shared/stores/theme.store';
import { Button } from '@/shared/ui/button';

const FOCUSABLE =
  'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface SettingLink {
  to: string;
  icon: LucideIcon;
  label: string;
  hint: string;
  permission?: PermissionRequirement;
}

/**
 * The profile button of the header and the drawer behind it: the account, personal preferences, shortcuts to every
 * settings page the person may open, and sign out.
 */
export function ProfileDrawer() {
  const { t } = useTranslation(['common', 'nav']);
  const { data: user } = useCurrentUser();
  const signOut = useSignOut();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const presence = usePresence(open);

  // Keyboard and focus: move into the drawer, give the focus back to the button when it closes.
  useEffect(() => {
    if (!open) return;
    const button = trigger.current;
    closeButton.current?.focus();
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      button?.focus();
    };
  }, [open]);

  if (!user) return null;

  // Keep Tab inside the drawer while it is open.
  const trapTab = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const items = [...(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const granted = user.permissions as GrantedPermissions | undefined;
  const allowed = (links: SettingLink[]) =>
    links.filter((link) => !link.permission || userHasPermission(granted, link.permission));

  const personal = allowed([
    {
      to: '/notifications/settings',
      icon: Bell,
      label: t('account.notifications'),
      hint: t('account.notificationsHint'),
    },
    {
      to: '/assistant?tab=settings',
      icon: Sparkles,
      label: t('account.assistant'),
      hint: t('account.assistantHint'),
      permission: 'ai.use',
    },
  ]);
  const workspace = allowed([
    {
      to: '/settings/workspace',
      icon: Building2,
      label: t('account.workspaceSettings'),
      hint: t('account.workspaceSettingsHint'),
      permission: 'admin.tenant.settings',
    },
    {
      to: '/leave?tab=settings',
      icon: CalendarOff,
      label: t('account.leave'),
      hint: t('account.leaveHint'),
      permission: 'leave.manage_types_policies',
    },
    {
      to: '/roles',
      icon: ShieldCheck,
      label: t('nav:roles'),
      hint: t('account.rolesHint'),
      permission: 'admin.role.view',
    },
    {
      to: '/retention',
      icon: Archive,
      label: t('nav:retention'),
      hint: t('account.retentionHint'),
      permission: 'gdpr.manage_retention',
    },
    {
      to: '/audit-log',
      icon: ScrollText,
      label: t('nav:auditLog'),
      hint: t('account.auditLogHint'),
      permission: 'admin.audit_log.view',
    },
  ]);

  const name = user.email.split('@')[0] ?? user.email;
  const role = user.roles[0]?.name;
  const roles = user.roles.map((r) => r.name);
  const close = () => setOpen(false);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t('accountMenu')}
        title={t('accountMenu')}
        onClick={() => setOpen(true)}
        className="flex min-h-11 items-center gap-3 rounded-xl p-1 transition-colors hover:bg-surface-muted active:scale-[0.97] md:pr-2"
      >
        <span
          aria-hidden="true"
          className="grid size-9 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground"
        >
          {name.slice(0, 2).toUpperCase()}
        </span>
        <span aria-hidden="true" className="hidden text-left md:block">
          <span className="block max-w-44 truncate text-sm font-semibold leading-tight">
            {name}
          </span>
          {role && (
            <span className="block max-w-44 truncate text-xs text-muted-foreground">{role}</span>
          )}
        </span>
        <ChevronDown className="hidden size-4 text-muted-foreground md:block" aria-hidden="true" />
      </button>
      {presence.mounted &&
        // On the page body, not inside the header: the header is its own stacking context and the
        // bottom navigation would otherwise cover the drawer on phones.
        createPortal(
          <>
            <div
              aria-hidden="true"
              data-state={presence.state}
              className="motion-fade scrim fixed inset-0 z-40"
              onClick={close}
            />
            <div
              ref={panel}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              data-state={presence.state}
              onKeyDown={trapTab}
              className="motion-sheet-right menu-panel fixed inset-y-2 right-0 z-50 flex w-full max-w-sm flex-col rounded-none rounded-l-3xl border-y-0 border-r-0 p-0"
            >
              <div className="flex items-start gap-3 border-b border-border p-4">
                <span
                  aria-hidden="true"
                  className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-base font-semibold text-accent-foreground"
                >
                  {name.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 id={titleId} className="truncate text-base font-semibold">
                    {user.email}
                  </h2>
                  <p className="truncate text-sm text-muted-foreground">{user.workspace.name}</p>
                  {roles.length > 0 && (
                    <ul className="mt-1.5 flex flex-wrap gap-1" aria-label={t('account.roles')}>
                      {roles.map((r) => (
                        <li
                          key={r}
                          className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground"
                        >
                          {r}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <Button
                  ref={closeButton}
                  variant="ghost"
                  size="icon"
                  className="-mr-1 -mt-1 shrink-0"
                  aria-label={t('close')}
                  onClick={close}
                >
                  <X className="size-5" aria-hidden="true" />
                </Button>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto p-4">
                <Section icon={UserRound} title={t('account.sectionAccount')}>
                  <SettingRow
                    link={{
                      to: '/profile',
                      icon: UserRound,
                      label: t('profile'),
                      hint: t('account.profileHint'),
                    }}
                    onClick={close}
                  />
                </Section>

                <Section icon={SlidersHorizontal} title={t('account.sectionPreferences')}>
                  <div className="space-y-4 px-1">
                    <LanguageSwitcher showLabel icon={Languages} />
                    <ThemeChoice />
                    <CompactMenuSwitch />
                  </div>
                </Section>

                {personal.length > 0 && (
                  <Section icon={Settings} title={t('account.sectionSettings')}>
                    {personal.map((link) => (
                      <SettingRow key={link.to} link={link} onClick={close} />
                    ))}
                  </Section>
                )}

                {workspace.length > 0 && (
                  <Section icon={Building2} title={t('account.sectionWorkspace')}>
                    {workspace.map((link) => (
                      <SettingRow key={link.to} link={link} onClick={close} />
                    ))}
                  </Section>
                )}
              </div>

              <div className="border-t border-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                <Button
                  variant="secondary"
                  className="w-full text-danger"
                  disabled={signOut.isPending}
                  onClick={() => signOut.mutate()}
                >
                  <LogOut className="size-5" aria-hidden="true" />
                  {t('signOut')}
                </Button>
              </div>
            </div>
          </>,
          document.body,
        )}
    </>
  );
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h3
        id={id}
        className="mb-2 flex items-center gap-1.5 px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
      >
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
        {title}
      </h3>
      <div className="space-y-0.5">{children}</div>
    </section>
  );
}

function SettingRow({ link, onClick }: { link: SettingLink; onClick: () => void }) {
  const labelId = useId();
  const hintId = useId();
  const Icon = link.icon;
  return (
    <Link
      to={link.to}
      onClick={onClick}
      aria-labelledby={labelId}
      aria-describedby={hintId}
      className="menu-item"
    >
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span id={labelId} className="block font-medium">
          {link.label}
        </span>
        <span id={hintId} className="block truncate text-xs text-muted-foreground">
          {link.hint}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}

const THEMES: { value: ThemePreference; icon: LucideIcon }[] = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'system', icon: Monitor },
];

/** Three side-by-side choices instead of a drop-down: every option is visible and one tap away. */
function ThemeChoice() {
  const { t } = useTranslation('common');
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);
  const name = useId();
  const labelId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <p id={labelId} className="flex items-center gap-2 text-sm font-medium">
        <Palette className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        {t('themeTitle')}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-surface p-1"
      >
        {THEMES.map(({ value, icon: Icon }) => (
          <label
            key={value}
            className={cn(
              'relative flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground',
              'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring',
              preference === value &&
                'bg-accent text-accent-foreground hover:text-accent-foreground',
            )}
          >
            <input
              type="radio"
              name={name}
              value={value}
              checked={preference === value}
              onChange={() => setPreference(value)}
              className="sr-only"
            />
            <Icon className="size-5" aria-hidden="true" />
            {t(`theme.${value}`)}
          </label>
        ))}
      </div>
    </div>
  );
}

/** The desktop side menu as an icon rail (docs/adr/0042-collapsible-sidebar.md); phones have no side menu. */
function CompactMenuSwitch() {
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
