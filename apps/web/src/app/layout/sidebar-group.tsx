import { ArrowUp, ArrowDown, type LucideIcon } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { NavGroup, NavItem } from '@/app/navigation/nav';
import { type MovableNavGroup, MOVABLE_NAV_GROUPS } from '@/app/navigation/nav-order';
import { cn } from '@/utils/cn';
import { Entry } from './sidebar-entry';

export function isMovable(group: NavGroup): group is MovableNavGroup {
  return (MOVABLE_NAV_GROUPS as readonly NavGroup[]).includes(group);
}

interface ArrangeControls {
  first: boolean;
  last: boolean;
  onMove: (direction: 'up' | 'down') => void;
}

export function Group({
  label,
  items,
  collapsed,
  arrange,
  trigger,
}: {
  label: string;
  items: NavItem[];
  collapsed: boolean;
  /** The "Arrange menu" button beside the heading of the first movable group. */
  trigger?: ReactNode;
  /** Move buttons beside the heading while the menu is being arranged (docs/adr/0046-menu-group-order.md). */
  arrange?: ArrangeControls;
}) {
  const { t } = useTranslation('nav');
  const id = useId();
  const headingClass =
    'px-3 text-[0.6875rem] font-semibold uppercase tracking-wider text-sidebar-muted';
  return (
    // On the rail a thin line stands for the heading, which stays as the list's name.
    <div
      className={
        collapsed
          ? 'mt-2 border-t border-sidebar-border/70 pt-2'
          : arrange
            ? 'mt-3 rounded-xl border border-dashed border-sidebar-muted/50 p-1'
            : 'mt-3'
      }
    >
      {arrange ? (
        <div className="flex items-center gap-1 pb-1">
          <p id={id} className={cn(headingClass, 'flex-1')}>
            {label}
          </p>
          <MoveButton
            icon={ArrowUp}
            label={t('moveGroupUp', { group: label })}
            disabled={arrange.first}
            onClick={() => arrange.onMove('up')}
          />
          <MoveButton
            icon={ArrowDown}
            label={t('moveGroupDown', { group: label })}
            disabled={arrange.last}
            onClick={() => arrange.onMove('down')}
          />
        </div>
      ) : trigger ? (
        <div className="flex items-center pb-1.5">
          <p id={id} className={cn(headingClass, 'flex-1')}>
            {label}
          </p>
          {trigger}
        </div>
      ) : (
        <p id={id} className={collapsed ? 'sr-only' : cn(headingClass, 'pb-1.5')}>
          {label}
        </p>
      )}
      <ul aria-labelledby={id} className="flex flex-col gap-1">
        {items.map((item) => (
          <Entry key={item.path} item={item} collapsed={collapsed} />
        ))}
      </ul>
    </div>
  );
}

/**
 * Buttons at a limit stay focusable (`aria-disabled`): a disabled button would drop the keyboard focus right after the
 * move that reached the end.
 */
function MoveButton({
  icon: Icon,
  label,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-disabled={disabled || undefined}
      onClick={() => !disabled && onClick()}
      title={label}
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-xl text-sidebar-muted transition-colors',
        disabled
          ? 'cursor-not-allowed opacity-40'
          : 'hover:bg-sidebar-border/60 hover:text-sidebar-foreground',
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </button>
  );
}
