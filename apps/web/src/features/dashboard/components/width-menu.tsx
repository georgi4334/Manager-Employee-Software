import { type DashboardSpan, DASHBOARD_SPANS } from '@intime/contracts';
import { ChevronDown, Check } from 'lucide-react';
import { useRef, useId, useEffect, type KeyboardEvent, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { usePopup } from '@/hooks/use-popup';
import { cn } from '@/utils/cn';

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

export function WidthMenu({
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
