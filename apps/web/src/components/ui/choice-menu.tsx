import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { usePopup } from '@/hooks/use-popup';
import { cn } from '@/utils/cn';

interface ChoiceMenuProps<T extends string> {
  /** What is chosen, e.g. "Status"; the button reads "Status: Open". */
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
  /** As a round pill that only shows the choice, next to other pills. */
  pill?: boolean;
}

/** A filter with one choice: a button that names it and opens the app's own drop-down. */
export function ChoiceMenu<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
  pill = false,
}: ChoiceMenuProps<T>) {
  const { t } = useTranslation('common');
  const { open, setOpen, presence, root, trigger, close, onBlur } = usePopup();
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();
  const current = options.findIndex((option) => option.value === value);
  const chosen = options[current]?.label ?? '';

  useEffect(() => {
    if (open) items.current[Math.max(0, current)]?.focus();
    // only when it opens: choosing closes it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = items.current.findIndex((item) => item === document.activeElement);
    const focus = (next: number) => {
      event.preventDefault();
      items.current[(next + options.length) % options.length]?.focus();
    };
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
    } else if (event.key === 'ArrowDown') focus(index + 1);
    else if (event.key === 'ArrowUp') focus(index - 1);
    else if (event.key === 'Home') focus(0);
    else if (event.key === 'End') focus(options.length - 1);
  };

  return (
    <div ref={root} className={cn('relative', className)} onBlur={onBlur}>
      <button
        ref={trigger}
        type="button"
        aria-label={pill ? t('choice', { label, value: chosen }) : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((isOpen) => !isOpen)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          'flex min-h-11 w-full items-center justify-between border border-border bg-surface text-left text-sm font-medium hover:bg-surface-muted aria-expanded:bg-surface-muted',
          pill ? 'gap-2 rounded-full px-4' : 'gap-3 rounded-xl px-3.5',
        )}
      >
        <span className="min-w-0 truncate">
          {pill ? chosen : t('choice', { label, value: chosen })}
        </span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>
      {presence.mounted && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          data-state={presence.state}
          onKeyDown={onKeyDown}
          className={cn(
            'motion-pop menu-panel absolute top-full z-20 mt-1.5 space-y-0.5',
            pill ? 'left-0 w-56' : 'inset-x-0',
          )}
        >
          {options.map((option, index) => {
            const selected = option.value === value;
            return (
              <button
                key={option.value}
                ref={(node) => {
                  items.current[index] = node;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                data-active={selected}
                onClick={() => {
                  if (!selected) onChange(option.value);
                  close();
                }}
                className={cn('menu-item', selected && 'font-semibold text-primary')}
              >
                <span className="min-w-0 flex-1 break-words">{option.label}</span>
                {selected && <Check className="size-4 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
