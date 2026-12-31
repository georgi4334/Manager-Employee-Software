import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/cn';
import { isValidTime, pad } from '@/utils/date-text';
import { chip, type PanelProps } from './picker-panel';

const HOURS = Array.from({ length: 24 }, (_, i) => pad(i));
const MINUTE_STEPS = Array.from({ length: 12 }, (_, i) => pad(i * 5));

/** The hours and minutes of a time field, 24 hours, in steps of five minutes. */
export function PickerClock({ value, onPick, onDone }: PanelProps) {
  const { t } = useTranslation('common');
  const valid = isValidTime(value);
  const hour = valid ? value.slice(0, 2) : null;
  const minute = valid ? value.slice(3, 5) : null;
  const hours = useRef<HTMLDivElement>(null);
  const minutes = useRef<HTMLDivElement>(null);

  // Bring the chosen values into view when the clock opens.
  useEffect(() => {
    for (const list of [hours.current, minutes.current]) {
      const selected = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (list && selected) list.scrollTop = selected.offsetTop - list.offsetTop - 44;
    }
    // Only on open; later picks keep the scroll position the person chose.
  }, []);

  // A minute that is not a multiple of five (typed by hand) stays visible and selectable.
  const minuteOptions =
    minute && !MINUTE_STEPS.includes(minute) ? [...MINUTE_STEPS, minute].sort() : MINUTE_STEPS;

  const column = (
    ref: typeof hours,
    items: string[],
    selected: string | null,
    onSelect: (item: string) => void,
    title: string,
  ) => (
    <div className="flex-1">
      <p className="py-1 text-center text-xs text-muted-foreground">{title}</p>
      <div ref={ref} role="group" aria-label={title} className="relative max-h-56 overflow-y-auto">
        {items.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={item === selected}
            onClick={() => onSelect(item)}
            className={cn(
              'flex min-h-11 w-full items-center justify-center rounded-md text-sm hover:bg-surface-muted',
              item === selected &&
                'bg-primary font-semibold text-primary-foreground hover:bg-primary/90',
            )}
          >
            {item}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div>
      <div className="flex gap-2">
        {column(hours, HOURS, hour, (h) => onPick(`${h}:${minute ?? '00'}`), t('hour'))}
        {column(minutes, minuteOptions, minute, (m) => onPick(`${hour ?? '09'}:${m}`), t('minute'))}
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
        <button
          type="button"
          className={chip}
          onClick={() => {
            onPick('');
            onDone();
          }}
        >
          {t('clear')}
        </button>
        <button type="button" className={cn(chip, 'text-primary')} onClick={onDone}>
          {t('done')}
        </button>
      </div>
    </div>
  );
}
