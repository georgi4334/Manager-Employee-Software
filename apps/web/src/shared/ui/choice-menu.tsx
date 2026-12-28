import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';
import { usePopup } from '@/shared/lib/use-popup';

interface ChoiceMenuProps<T extends string> {
  /** What is chosen, e.g. "Status"; the button reads "Status: Open". */
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}

/** A filter with one choice: a button that names it and opens the app's own drop-down. */
export function ChoiceMenu<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: ChoiceMenuProps<T>) {
  const { t } = useTranslation('common');
  const { open, setOpen, presence, root, trigger, close, onBlur } = usePopup();
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();
  const current = options.findIndex((option) => option.value === value);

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
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3.5 text-left text-sm font-medium hover:bg-surface-muted aria-expanded:bg-surface-muted"
      >
        <span className="min-w-0 truncate">
          {t('choice', { label, value: options[current]?.label ?? '' })}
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
          className="motion-pop menu-panel absolute inset-x-0 top-full z-20 mt-1.5 space-y-0.5"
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
