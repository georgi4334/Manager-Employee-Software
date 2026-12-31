import { create } from 'zustand';
import type { NavGroup } from './nav';
import {
  isDefaultGroupOrder,
  MOVABLE_NAV_GROUPS,
  moveNavGroup,
  normalizeGroupOrder,
  type MovableNavGroup,
} from './nav-order';

export const NAV_ORDER_STORAGE_KEY = 'intime.navOrder';

function readOrder(): MovableNavGroup[] {
  try {
    const raw = window.localStorage.getItem(NAV_ORDER_STORAGE_KEY);
    return normalizeGroupOrder(raw ? (JSON.parse(raw) as unknown) : null);
  } catch {
    return [...MOVABLE_NAV_GROUPS];
  }
}

function writeOrder(order: readonly MovableNavGroup[]): void {
  try {
    if (isDefaultGroupOrder(order)) window.localStorage.removeItem(NAV_ORDER_STORAGE_KEY);
    else window.localStorage.setItem(NAV_ORDER_STORAGE_KEY, JSON.stringify(order));
  } catch {
    // Storage can be blocked (private mode); the order then lasts for this session only.
  }
}

interface NavOrderState {
  /** The order of the headed menu groups (docs/adr/0046-menu-group-order.md). */
  order: MovableNavGroup[];
  move: (group: MovableNavGroup, direction: 'up' | 'down', visible: readonly NavGroup[]) => void;
  reset: () => void;
}

export const useNavOrderStore = create<NavOrderState>((set, get) => ({
  order: readOrder(),
  move: (group, direction, visible) => {
    const order = moveNavGroup(get().order, group, direction, visible);
    writeOrder(order);
    set({ order });
  },
  reset: () => {
    const order = [...MOVABLE_NAV_GROUPS];
    writeOrder(order);
    set({ order });
  },
}));

/** Reads the stored order again (tests reset storage between cases). */
export function reloadNavOrderState(): void {
  useNavOrderStore.setState({ order: readOrder() });
}
