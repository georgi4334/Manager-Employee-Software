import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';
import type { CalendarItem } from '../utils/items';
import { KIND_DOT } from '../utils/kinds';

export interface PanelItemProps {
  item: CalendarItem;
  date: string;
  onOpen: (item: CalendarItem, date: string) => void;
}

/** The name of a row. The button covers the whole row, so a click anywhere opens it. */
export function OpenButton({
  item,
  date,
  onOpen,
  children,
}: PanelItemProps & { children: ReactNode }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => onOpen(item, date)}
      className="min-w-0 break-words text-left font-semibold leading-snug underline-offset-4 after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-ring group-hover:underline"
    >
      {children}
    </button>
  );
}

/** The coloured line that says what kind of item a row is. */
export const Bar = ({ kind }: { kind: CalendarItem['kind'] }) => (
  <span
    aria-hidden="true"
    className={cn('w-1 shrink-0 self-stretch rounded-full', KIND_DOT[kind])}
  />
);
