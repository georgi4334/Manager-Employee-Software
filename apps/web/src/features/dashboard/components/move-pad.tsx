import type { GridDirection } from '@intime/contracts';
import { type LucideIcon, ArrowUp, ArrowLeft, ArrowRight, ArrowDown, Move } from 'lucide-react';
import { useRef, useId, useEffect, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { usePopup } from '@/hooks/use-popup';
import { motionEnabled } from '@/hooks/use-presence';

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

export function MovePad({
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
