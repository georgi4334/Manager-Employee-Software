import type { CalendarLinkKind } from '@intime/contracts';
import { CalendarDays, CalendarPlus, Mail, Smartphone, type LucideIcon } from 'lucide-react';

/** A picture for each kind of calendar that can be connected; no company logos. */
export const LINK_ICON: Record<CalendarLinkKind, LucideIcon> = {
  google: CalendarDays,
  outlook: Mail,
  apple: Smartphone,
  other: CalendarPlus,
};
