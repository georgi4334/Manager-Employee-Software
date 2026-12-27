import { DASHBOARD_SPANS, type DashboardSpan, type GridDirection } from '@intime/contracts';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  GripVertical,
  Move,
  Trash2,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';
import { motionEnabled, usePresence } from '@/shared/lib/motion';
import { Button } from '@/shared/ui/button';

/**
 * The toolbar of one widget while the dashboard is arranged (docs/adr/0044-dashboard-grid.md, "Edit toolbar"): its name
 * (also the handle to drag it by), a width menu, a move pad and remove, on one row at every width.
 */

/** Four cells, the first `span` filled: a picture of the width (decoration only). */
export function SpanGlyph({ span, className }: { span: DashboardSpan; className?: string }) {
  return (
    <span aria-hidden="true" data-span={span} className={cn('inline-flex gap-[2px]', className)}>
      {DASHBOARD_SPANS.map((cell) => (
        <span
          key={cell}
          data-filled={cell <= span || undefined}
          className={cn(
            'block h-3 w-1.5 rounded-[1.5px]',
            cell <= span ? 'bg-primary' : 'bg-border',
          )}
        />
      ))}
    </span>
  );
}

/** Open state of a small pop-up: closes on a click or tap outside, and when focus leaves it. */
function usePopup() {
  const [open, setOpen] = useState(false);
  const presence = usePresence(open, 140);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);
  const close = (focusTrigger = true) => {
    setOpen(false);
    if (focusTrigger) trigger.current?.focus();
  };
  const onBlur = (event: FocusEvent) => {
    const next = event.relatedTarget as Node | null;
    if (next && !root.current?.contains(next)) setOpen(false);
  };
  return { open, setOpen, presence, root, trigger, close, onBlur };
}

function WidthMenu({
  name,
  span,
  onResize,
}: {
  name: string;
  span: DashboardSpan;
  onResize: (span: DashboardSpan) => void;
}) {
  const { t } = useTranslation('dashboard');
  const { open, setOpen, presence, root, trigger, close, onBlur } = usePopup();
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  useEffect(() => {
    if (open) items.current[DASHBOARD_SPANS.indexOf(span)]?.focus();
    // only when it opens: choosing closes it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = items.current.findIndex((item) => item === document.activeElement);
    const focus = (next: number) => {
      event.preventDefault();
      items.current[(next + DASHBOARD_SPANS.length) % DASHBOARD_SPANS.length]?.focus();
    };
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
    } else if (event.key === 'ArrowDown') focus(index + 1);
    else if (event.key === 'ArrowUp') focus(index - 1);
    else if (event.key === 'Home') focus(0);
    else if (event.key === 'End') focus(DASHBOARD_SPANS.length - 1);
  };

  return (
    <div ref={root} className="relative" onBlur={onBlur}>
      <button
        ref={trigger}
        type="button"
        aria-label={t('widthCurrent', { name, width: t(`span.${span}`) })}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className="flex min-h-11 items-center gap-1.5 rounded-md px-2 text-xs font-medium tabular-nums hover:bg-surface-muted aria-expanded:bg-surface-muted"
      >
        <SpanGlyph span={span} />
        {/* the four cells say it too: on a narrow widget the name needs the room */}
        <span aria-hidden="true" className="hidden @xs:inline">
          {t(`spanShort.${span}`)}
        </span>
        <ChevronDown
          className={cn('size-3.5 shrink-0 transition-transform', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      {presence.mounted && (
        <div
          id={menuId}
          role="menu"
          aria-label={t('widthOf', { name })}
          data-state={presence.state}
          onKeyDown={onKeyDown}
          style={{ '--pop-origin': 'top right' } as CSSProperties}
          className="motion-pop menu-panel absolute right-0 top-full z-20 mt-1 w-52 space-y-0.5"
        >
          {DASHBOARD_SPANS.map((option, index) => {
            const selected = option === span;
            return (
              <button
                key={option}
                ref={(node) => {
                  items.current[index] = node;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                data-active={selected}
                onClick={() => {
                  onResize(option);
                  close();
                }}
                className={cn('menu-item', selected && 'font-semibold text-primary')}
              >
                <SpanGlyph span={option} />
                <span className="flex-1 text-left">{t(`span.${option}`)}</span>
                {selected && <Check className="size-4 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const PAD: { direction: GridDirection; icon: LucideIcon; cell: string }[] = [
  { direction: 'up', icon: ArrowUp, cell: 'col-start-2 row-start-1' },
  { direction: 'left', icon: ArrowLeft, cell: 'col-start-1 row-start-2' },
  { direction: 'right', icon: ArrowRight, cell: 'col-start-3 row-start-2' },
  { direction: 'down', icon: ArrowDown, cell: 'col-start-2 row-start-3' },
];

const KEYS: Record<string, GridDirection> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

function MovePad({
  name,
  position,
  canMove,
  onMove,
}: {
  name: string;
  /** Changes on every move, so focus and scrolling can follow. */
  position: number;
  canMove: (direction: GridDirection) => boolean;
  onMove: (direction: GridDirection) => void;
}) {
  const { t } = useTranslation('dashboard');
  const { open, setOpen, presence, root, trigger, close, onBlur } = usePopup();
  const buttons = useRef<Partial<Record<GridDirection, HTMLButtonElement | null>>>({});
  const pressed = useRef<GridDirection | null>(null);
  const padId = useId();

  // After a move the card sits somewhere else: keep it in view and keep focus in the pad.
  useEffect(() => {
    const last = pressed.current;
    if (!last) return;
    pressed.current = null;
    root.current?.closest('li')?.scrollIntoView?.({
      block: 'nearest',
      behavior: motionEnabled() ? 'smooth' : 'auto',
    });
    const target =
      (canMove(last) && buttons.current[last]) ||
      PAD.map((p) => p.direction)
        .filter(canMove)
        .map((d) => buttons.current[d])
        .find(Boolean);
    (target ?? trigger.current)?.focus();
    // runs when the position changed, i.e. after a move
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position]);

  const move = (direction: GridDirection) => {
    if (!canMove(direction)) return;
    pressed.current = direction;
    onMove(direction);
  };

  useEffect(() => {
    if (open)
      PAD.map((p) => buttons.current[p.direction])
        .find((b) => b && !b.disabled)
        ?.focus();
  }, [open]);

  return (
    <div ref={root} className="relative" onBlur={onBlur}>
      <Button
        ref={trigger}
        variant="ghost"
        size="icon"
        aria-label={t('moveMenu', { name })}
        aria-expanded={open}
        aria-controls={open ? padId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="aria-expanded:bg-surface-muted"
      >
        <Move className="size-4" aria-hidden="true" />
      </Button>
      {presence.mounted && (
        <div
          id={padId}
          role="group"
          aria-label={t('moveMenu', { name })}
          data-state={presence.state}
          onKeyDown={(event) => {
            const direction = KEYS[event.key];
            if (direction) {
              event.preventDefault();
              move(direction);
            } else if (event.key === 'Escape') {
              event.stopPropagation();
              close();
            }
          }}
          style={{ '--pop-origin': 'top right' } as CSSProperties}
          className="motion-pop menu-panel absolute right-0 top-full z-20 mt-1 grid grid-cols-[repeat(3,2.75rem)] grid-rows-[repeat(3,2.75rem)] gap-0.5 p-1"
        >
          {PAD.map(({ direction, icon: Icon, cell }) => (
            <Button
              key={direction}
              ref={(node) => {
                buttons.current[direction] = node;
              }}
              variant="ghost"
              size="icon"
              className={cell}
              aria-label={t(`move.${direction}`, { name })}
              disabled={!canMove(direction)}
              onClick={() => move(direction)}
            >
              <Icon className="size-4" aria-hidden="true" />
            </Button>
          ))}
          <Move
            className="col-start-2 row-start-2 size-4 self-center justify-self-center text-muted-foreground"
            aria-hidden="true"
          />
        </div>
      )}
    </div>
  );
}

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
  /** Pressing the name side starts a drag (mouse and pen). */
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

const UNDO_MS = 8000;

/**
 * "In today · Removed … Undo": only the last removal, for a few seconds (nothing is saved until Save). Inverse colours,
 * a filled Undo and a countdown line, so it is seen at once.
 */
export function UndoToast({
  name,
  stamp,
  onUndo,
  onDismiss,
}: {
  /** The removed widget's name; null hides the toast. */
  name: string | null;
  /** Changes with every removal, so the countdown restarts. */
  stamp: number;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation('dashboard');
  const presence = usePresence(name !== null);
  const undo = useRef<HTMLButtonElement>(null);
  const [shown, setShown] = useState(name);
  if (name !== null && name !== shown) setShown(name);

  useEffect(() => {
    if (name === null) return;
    // the remove button is gone: focus goes to Undo so it is one key away
    undo.current?.focus();
    const timer = setTimeout(onDismiss, UNDO_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, stamp]);

  if (!presence.mounted) return null;
  return (
    <div
      role="status"
      data-state={presence.state}
      className="motion-toast fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 overflow-hidden rounded-2xl bg-foreground p-3 text-background shadow-2xl md:bottom-8"
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-xl bg-background/15"
      >
        <Trash2 className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{shown}</p>
        <p className="text-xs text-background/80">{t('removedNote')}</p>
      </div>
      <Button ref={undo} onClick={onUndo} className="shrink-0">
        <Undo2 className="size-4" aria-hidden="true" />
        {t('undo')}
      </Button>
      <button
        type="button"
        aria-label={t('dismiss')}
        onClick={onDismiss}
        className="flex size-11 shrink-0 items-center justify-center rounded-md text-background/80 hover:bg-background/10"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
      <span
        key={stamp}
        aria-hidden="true"
        className="toast-countdown absolute inset-x-0 bottom-0 h-1 origin-left bg-primary"
        style={{ animationDuration: `${UNDO_MS}ms` }}
      />
    </div>
  );
}
