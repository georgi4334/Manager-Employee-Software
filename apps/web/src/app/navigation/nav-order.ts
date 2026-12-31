import type { NavGroup, NavItem } from './nav';

/** The headed groups a person may arrange (docs/adr/0046-menu-group-order.md); `top` and `admin` stay in place. */
export const MOVABLE_NAV_GROUPS = ['workday', 'work', 'people', 'growth', 'insights'] as const;
export type MovableNavGroup = (typeof MOVABLE_NAV_GROUPS)[number];

function isMovable(value: unknown): value is MovableNavGroup {
  return (MOVABLE_NAV_GROUPS as readonly unknown[]).includes(value);
}

/** A stored order made safe: known ids once each, missing groups appended in the default order. */
export function normalizeGroupOrder(stored: unknown): MovableNavGroup[] {
  const known = Array.isArray(stored) ? stored.filter(isMovable) : [];
  const unique = [...new Set(known)];
  return [...unique, ...MOVABLE_NAV_GROUPS.filter((g) => !unique.includes(g))];
}

export function isDefaultGroupOrder(order: readonly MovableNavGroup[]): boolean {
  return order.every((group, i) => group === MOVABLE_NAV_GROUPS[i]);
}

/**
 * Swaps a group with its nearest visible neighbour in the given direction; groups the person cannot see keep their
 * places. Past either end (or for a group that is not visible) the order is returned unchanged.
 */
export function moveNavGroup(
  order: readonly MovableNavGroup[],
  group: MovableNavGroup,
  direction: 'up' | 'down',
  visible: readonly NavGroup[] = order,
): MovableNavGroup[] {
  const next = [...order];
  const from = next.indexOf(group);
  if (from < 0 || !visible.includes(group)) return next;
  const step = direction === 'up' ? -1 : 1;
  for (let to = from + step; to >= 0 && to < next.length; to += step) {
    if (visible.includes(next[to]!)) {
      [next[from], next[to]] = [next[to]!, next[from]!];
      return next;
    }
  }
  return next;
}

/** The menu order of all groups: `top`, the movable groups as arranged, then `admin`. */
export function navGroupOrder(order: readonly MovableNavGroup[] = MOVABLE_NAV_GROUPS): NavGroup[] {
  return ['top', ...normalizeGroupOrder(order), 'admin'];
}

/** The visible entries by group, in menu order; groups without a visible entry are left out. */
export function groupNavItems(
  items: readonly NavItem[],
  order: readonly MovableNavGroup[] = MOVABLE_NAV_GROUPS,
): { group: NavGroup; items: NavItem[] }[] {
  return navGroupOrder(order)
    .map((group) => ({
      group,
      items: items.filter((i) => i.group === group),
    }))
    .filter((g) => g.items.length > 0);
}
