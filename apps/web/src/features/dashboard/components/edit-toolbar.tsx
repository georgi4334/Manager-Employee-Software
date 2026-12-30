import type { DashboardSpan, GridDirection } from '@intime/contracts';
import { type LucideIcon, GripVertical, X } from 'lucide-react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { MovePad } from './move-pad';
import { WidthMenu } from './width-menu';

export function WidgetToolbar({
  id,
  name,
  icon: Icon,
  span,
  position,
  canMove,
  onMove,
  onResize,
  onRemove,
  onPress,
}: {
  id: string;
  name: string;
  icon: LucideIcon;
  span: DashboardSpan;
  position: number;
  canMove: (direction: GridDirection) => boolean;
  onMove: (direction: GridDirection) => void;
  onResize: (span: DashboardSpan) => void;
  onRemove: () => void;
  /** Pressing the name side starts a drag (mouse). */
  onPress?: (event: ReactPointerEvent) => void;
}) {
  const { t } = useTranslation('dashboard');
  return (
    <div
      data-toolbar={id}
      // its own layer above the cards (glass makes every card one), and above everything while a menu is open
      className="glass @container relative z-[4] flex min-w-0 flex-nowrap items-center gap-0.5 rounded-lg py-0.5 pl-2.5 pr-0.5 has-[[aria-expanded=true]]:z-[7]"
    >
      <span
        data-drag-handle
        onPointerDown={onPress}
        className="flex min-h-11 min-w-0 flex-1 cursor-grab select-none items-center pointer-coarse:cursor-auto"
      >
        <GripVertical
          className="size-4 shrink-0 text-muted-foreground pointer-coarse:hidden"
          aria-hidden="true"
        />
        <Icon
          className="hidden size-4 shrink-0 text-muted-foreground pointer-coarse:block"
          aria-hidden="true"
        />
        <span className="ml-1.5 min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
      </span>
      <WidthMenu name={name} span={span} onResize={onResize} />
      <MovePad name={name} position={position} canMove={canMove} onMove={onMove} />
      <span aria-hidden="true" className="mx-0.5 h-6 w-px shrink-0 bg-border" />
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('remove', { name })}
        onClick={onRemove}
        className="text-muted-foreground hover:bg-danger/10 hover:text-danger focus-visible:text-danger"
      >
        <X className="size-4" aria-hidden="true" />
      </Button>
    </div>
  );
}
