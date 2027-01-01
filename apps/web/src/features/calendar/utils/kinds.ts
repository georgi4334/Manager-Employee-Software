import type { ItemKind } from './items';

/** The small dot of a kind (legend, month cells, cards). */
export const KIND_DOT: Record<ItemKind, string> = {
  personal: 'bg-primary',
  team: 'bg-info',
  company: 'bg-success',
  one_on_one: 'bg-meeting',
  leave: 'bg-warning',
  holiday: 'bg-accent-foreground',
};

/** The hue of an `.event-tint` block and of its bar (`bg-[var(--event)]`). */
export const KIND_EVENT: Record<ItemKind, string> = {
  personal: '[--event:var(--primary)]',
  team: '[--event:var(--info)]',
  company: '[--event:var(--success)]',
  one_on_one: '[--event:var(--meeting)]',
  leave: '[--event:var(--warning)]',
  holiday: '[--event:var(--accent-foreground)]',
};

/** Text colour per kind (the AA-checked tokens). */
export const KIND_TEXT: Record<ItemKind, string> = {
  personal: 'text-primary',
  team: 'text-info',
  company: 'text-success',
  one_on_one: 'text-meeting',
  leave: 'text-warning',
  holiday: 'text-accent-foreground',
};
