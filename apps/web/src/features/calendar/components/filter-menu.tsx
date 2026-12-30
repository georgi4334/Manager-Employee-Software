import { PUBLIC_HOLIDAY_COUNTRIES, type PublicHolidayCountry } from '@intime/contracts';
import { SlidersHorizontal } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { usePresence } from '@/hooks/use-presence';
import type { ItemKind } from '../utils/items';
import { KIND_DOT } from '../utils/kinds';
import { LayerToggle } from './layer-toggle';

export interface FilterMenuProps {
  /** The layers this person can have. */
  kinds: readonly ItemKind[];
  layers: ReadonlySet<ItemKind>;
  onToggleLayer: (kind: ItemKind) => void;
  countries: ReadonlySet<PublicHolidayCountry>;
  onToggleCountry: (country: PublicHolidayCountry) => void;
  /** The holiday feed is down and built-in days are shown. */
  offline: boolean;
}

/** What the calendar shows, behind one button that says how much is hidden. */
export function FilterMenu({
  kinds,
  layers,
  onToggleLayer,
  countries,
  onToggleCountry,
  offline,
}: FilterMenuProps) {
  const { t } = useTranslation('calendar');
  const [open, setOpen] = useState(false);
  const presence = usePresence(open, 140);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const showHolidays = layers.has('holiday');
  const hidden =
    kinds.filter((kind) => !layers.has(kind)).length +
    (showHolidays ? PUBLIC_HOLIDAY_COUNTRIES.filter((c) => !countries.has(c)).length : 0);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    // Up to lg the menu starts at the left of the header (its positioned parent), then it hangs on the button.
    <div ref={root} className="lg:relative">
      <Button
        ref={trigger}
        variant="secondary"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <SlidersHorizontal className="size-4" aria-hidden="true" />
        {t('filter.open')}{' '}
        {hidden > 0 && (
          <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">
            {t('filter.hidden', { count: hidden })}
          </span>
        )}
      </Button>
      {presence.mounted && (
        <div
          id={panelId}
          data-state={presence.state}
          className="motion-pop menu-panel absolute inset-x-0 top-full z-20 mt-2 sm:right-auto sm:w-80 lg:left-auto lg:right-0"
        >
          <fieldset>
            <legend className="sr-only">{t('layers.label')}</legend>
            {kinds.map((kind) => (
              <LayerToggle
                key={kind}
                checked={layers.has(kind)}
                onChange={() => onToggleLayer(kind)}
                dot={KIND_DOT[kind]}
                label={t(`layers.${kind}`)}
              />
            ))}
          </fieldset>
          {showHolidays && (
            <>
              <fieldset>
                <legend className="sr-only">{t('holidays.label')}</legend>
                {PUBLIC_HOLIDAY_COUNTRIES.map((country) => (
                  <LayerToggle
                    key={country}
                    className="pl-[2.125rem]"
                    checked={countries.has(country)}
                    onChange={() => onToggleCountry(country)}
                    label={t(`holidays.countries.${country}`)}
                  />
                ))}
              </fieldset>
              <p className="mt-1 border-t border-border px-3 py-2.5 text-xs">
                {offline ? t('holidays.offline') : t('holidays.informational')}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
