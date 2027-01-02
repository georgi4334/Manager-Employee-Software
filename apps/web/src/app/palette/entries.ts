import type { GrantedPermissions } from '@intime/contracts';
import {
  Bell,
  CalendarPlus,
  CalendarOff,
  CalendarSync,
  Clock,
  MessageSquarePlus,
  PackageOpen,
  ShieldPlus,
  Timer,
  UserPlus,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { visibleNavItems } from '@/app/navigation/nav';
import {
  PAGE_SECTIONS,
  sectionHref,
  visibleSections,
  type Features,
  type SectionPage,
} from '@/app/navigation/sections';
import { paths } from '@/config/paths';
import { useCurrentUser } from '@/lib/auth';
import { userHasPermission, type PermissionRequirement } from '@/lib/authorization';

/** Actions start where the work happens: they only navigate (docs/adr/0039-command-palette.md). */
export const PALETTE_ACTIONS = [
  { id: 'requestLeave', to: paths.leave.getHref(), icon: CalendarOff, permission: 'leave.request' },
  {
    id: 'newRequest',
    to: paths.requests.getHref({ new: '1' }),
    icon: PackageOpen,
    permission: 'request.create',
  },
  { id: 'logTime', to: paths.time.getHref(), icon: Timer, permission: 'time.log' },
  { id: 'checkIn', to: paths.attendance.getHref(), icon: Clock, permission: 'attendance.record' },
  {
    id: 'newEvent',
    to: paths.calendar.getHref(),
    icon: CalendarPlus,
    permission: 'calendar.manage_own',
  },
  {
    id: 'connectCalendar',
    to: paths.calendar.getHref({ connect: '1' }),
    icon: CalendarSync,
    permission: 'calendar.manage_own',
  },
  {
    id: 'giveFeedback',
    to: paths.feedback.getHref(),
    icon: MessageSquarePlus,
    permission: 'feedback.give',
  },
  {
    id: 'addEmployee',
    to: paths.employees.new.getHref(),
    icon: UserPlus,
    permission: 'employee.create',
  },
  {
    id: 'newRole',
    to: paths.roles.new.getHref(),
    icon: ShieldPlus,
    permission: 'admin.role.manage',
  },
  { id: 'myProfile', to: paths.profile.getHref(), icon: UserRound },
  { id: 'notificationSettings', to: paths.notifications.settings.getHref(), icon: Bell },
] as const satisfies readonly {
  id: string;
  to: string;
  icon: LucideIcon;
  permission?: PermissionRequirement;
}[];
export type PaletteActionId = (typeof PALETTE_ACTIONS)[number]['id'];

export type PaletteTarget =
  | { kind: 'page'; id: string; to: string; icon: LucideIcon; labelKey: string }
  | {
      kind: 'section';
      id: string;
      to: string;
      icon: LucideIcon;
      labelKey: string;
      /** `<ns>:tabs.<name>` */
      sectionKey: string;
    }
  | { kind: 'action'; id: PaletteActionId; to: string; icon: LucideIcon };

/** Pages, their sections and the actions the user may use, in menu order (pure, tested). */
export function paletteTargets(
  granted: GrantedPermissions | undefined,
  features: Features = {},
): PaletteTarget[] {
  const targets: PaletteTarget[] = [];
  for (const item of visibleNavItems(granted)) {
    targets.push({
      kind: 'page',
      id: item.path,
      to: item.path,
      icon: item.icon,
      labelKey: item.labelKey,
    });
    if (!(item.path in PAGE_SECTIONS)) continue;
    const page = item.path as SectionPage;
    const sections = visibleSections(page, granted, features) as string[];
    if (sections.length < 2) continue;
    for (const name of sections)
      targets.push({
        kind: 'section',
        id: `${page}#${name}`,
        to: sectionHref(page, name, sections[0]!),
        icon: item.icon,
        labelKey: item.labelKey,
        sectionKey: `${PAGE_SECTIONS[page].ns}:tabs.${name}`,
      });
  }
  for (const action of PALETTE_ACTIONS) {
    if ('permission' in action && !userHasPermission(granted, action.permission)) continue;
    targets.push({ kind: 'action', id: action.id, to: action.to, icon: action.icon });
  }
  return targets;
}

export interface PaletteEntry {
  kind: 'page' | 'section' | 'action';
  id: string;
  to: string;
  icon: LucideIcon;
  /** What is matched and read out ("Leave › Approvals" for a section). */
  label: string;
  /** For a section: page and section label, shown as `Crumbs`. */
  crumbs?: readonly string[];
}

/** The targets with their translated labels. */
export function useStaticEntries(): PaletteEntry[] {
  const { data: user } = useCurrentUser();
  const { t } = useTranslation(['palette', 'nav']);
  const permissions = user?.permissions as GrantedPermissions | undefined;
  const features = user?.workspace;
  // Built once per user and language, not on every keystroke of the palette.
  return useMemo(() => {
    const text = t as unknown as (key: string) => string;
    const entries = paletteTargets(permissions, features).map((target) => {
      switch (target.kind) {
        case 'page':
          return { ...target, label: text(`nav:${target.labelKey}`) };
        case 'section': {
          const page = text(`nav:${target.labelKey}`);
          const section = text(target.sectionKey);
          return {
            ...target,
            label: t('palette:section', { page, section }),
            crumbs: [page, section],
          };
        }
        case 'action':
          return { ...target, label: t(`palette:actions.${target.id}`) };
      }
    });
    // A section named like its page ("Projects › Projects") only repeats the page entry.
    return entries.filter(
      (entry) =>
        entry.kind !== 'section' ||
        !('sectionKey' in entry) ||
        text(entry.sectionKey) !== text(`nav:${entry.labelKey}`),
    );
  }, [permissions, features, t]);
}
