import { CalendarDays, Clock } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type InputHTMLAttributes,
  type Ref,
} from 'react';
import { useTranslation } from 'react-i18next';
import { usePresence } from '@/hooks/use-presence';
import { cn } from '@/utils/cn';
import { isValidDate, isValidTime } from '@/utils/date-text';
import { PickerCalendar } from './picker-calendar';
import { PickerClock } from './picker-clock';

type Kind = 'date' | 'time';

const complete = (kind: Kind, text: string) =>
  text === '' || (kind === 'date' ? isValidDate(text) : isValidTime(text));

/** Sets the value the way typing would, so React and react-hook-form see a normal change event. */
function setNativeValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

export interface PickerInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  kind: Kind;
  invalid?: boolean;
  ref?: Ref<HTMLInputElement>;
}

/**
 * A text field that holds `YYYY-MM-DD` or `HH:MM` (typing works) plus a button that opens a
 * calendar or a clock. Change events fire only for an empty or complete value, like a native
 * date input, so partial typing never reaches forms or queries.
 */
export function PickerInput({
  kind,
  invalid,
  className,
  ref,
  value,
  defaultValue,
  onChange,
  onBlur,
  onFocus,
  disabled,
  ...props
}: PickerInputProps) {
  const { t } = useTranslation('common');
  const input = useRef<HTMLInputElement | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const popoverId = useId();
  const [open, setOpen] = useState(false);
  const presence = usePresence(open, 140);
  const [alignRight, setAlignRight] = useState(false);
  const [current, setCurrent] = useState('');
  const lastValid = useRef('');

  // Controlled use keeps its own draft so partial typing stays visible without reaching onChange.
  const controlled = value !== undefined;
  const [draft, setDraft] = useState(String(value ?? ''));
  const [seen, setSeen] = useState(value);
  if (controlled && value !== seen) {
    setSeen(value);
    setDraft(String(value));
  }

  const setRefs = (node: HTMLInputElement | null) => {
    input.current = node;
    if (typeof ref === 'function') return ref(node);
    if (ref) ref.current = node;
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const text = event.target.value;
    if (controlled) setDraft(text);
    if (!complete(kind, text)) return;
    lastValid.current = text;
    onChange?.(event);
  };

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  // In a dialog the panel can open below the visible part.
  useEffect(() => {
    if (open) document.getElementById(popoverId)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, popoverId]);

  const toggle = () => {
    if (open) return close(false);
    const text = input.current?.value ?? '';
    setCurrent(complete(kind, text) ? text : '');
    const rect = wrapper.current?.getBoundingClientRect();
    // Inside a dialog the panel has to fit the dialog, not the window.
    const edge =
      wrapper.current?.closest('[role="dialog"]')?.getBoundingClientRect().right ??
      window.innerWidth;
    setAlignRight(Boolean(rect && rect.left + 320 > edge));
    setOpen(true);
  };

  const pick = (text: string) => {
    if (!input.current) return;
    setNativeValue(input.current, text);
    lastValid.current = text;
    setCurrent(text);
  };

  const Icon = kind === 'date' ? CalendarDays : Clock;

  return (
    <div
      ref={wrapper}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          close(true);
        }
      }}
    >
      <input
        {...props}
        ref={setRefs}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        disabled={disabled}
        placeholder={
          props.placeholder ?? t(kind === 'date' ? 'datePlaceholder' : 'timePlaceholder')
        }
        aria-invalid={invalid || undefined}
        {...(controlled ? { value: draft } : { defaultValue })}
        onChange={handleChange}
        onFocus={(event) => {
          if (complete(kind, event.target.value)) lastValid.current = event.target.value;
          onFocus?.(event);
        }}
        onBlur={(event) => {
          // An unfinished entry never reached the form: show what the form still holds.
          if (!complete(kind, event.target.value)) {
            if (controlled) setDraft(lastValid.current);
            else event.target.value = lastValid.current;
          }
          onBlur?.(event);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && event.altKey && !disabled) toggle();
          props.onKeyDown?.(event);
        }}
        className={cn(
          // 16px font on mobile stops iOS from zooming into the field on focus.
          'min-h-11 w-full rounded-md border bg-surface pl-3 pr-12 text-base text-foreground placeholder:text-muted-foreground disabled:opacity-60 md:text-sm',
          invalid ? 'border-danger' : 'border-border',
          className,
        )}
      />
      <button
        ref={trigger}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={toggle}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground disabled:opacity-60"
      >
        <Icon className="size-5" aria-hidden="true" />
        {/* text content, not aria-label: a field label like "Calendar" must not match the button */}
        <span className="sr-only">{t(kind === 'date' ? 'chooseDate' : 'chooseTime')}</span>
      </button>
      {presence.mounted && (
        <div
          id={popoverId}
          role="dialog"
          aria-label={t(kind === 'date' ? 'chooseDate' : 'chooseTime')}
          data-state={presence.state}
          style={{ '--pop-origin': alignRight ? 'top right' : 'top left' } as CSSProperties}
          className={cn(
            'motion-pop menu-panel absolute top-full z-40 scroll-my-4 mt-1 w-[19.5rem] max-w-[calc(100vw-2rem)] p-3',
            alignRight ? 'right-0' : 'left-0',
          )}
        >
          {kind === 'date' ? (
            <PickerCalendar value={current} onPick={pick} onDone={() => close(true)} />
          ) : (
            <PickerClock value={current} onPick={pick} onDone={() => close(true)} />
          )}
        </div>
      )}
    </div>
  );
}
