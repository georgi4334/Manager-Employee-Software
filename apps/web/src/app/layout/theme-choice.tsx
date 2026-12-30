import { type LucideIcon, Sun, Moon, Monitor, Palette } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { type ThemePreference, useThemeStore } from '@/stores/theme.store';
import { cn } from '@/utils/cn';

const THEMES: { value: ThemePreference; icon: LucideIcon }[] = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'system', icon: Monitor },
];

/** Three side-by-side choices instead of a drop-down: every option is visible and one tap away. */
export function ThemeChoice() {
  const { t } = useTranslation('common');
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);
  const name = useId();
  const labelId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <p id={labelId} className="flex items-center gap-2 text-sm font-medium">
        <Palette className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        {t('themeTitle')}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-surface p-1"
      >
        {THEMES.map(({ value, icon: Icon }) => (
          <label
            key={value}
            className={cn(
              'relative flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground',
              'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring',
              preference === value &&
                'bg-accent text-accent-foreground hover:text-accent-foreground',
            )}
          >
            <input
              type="radio"
              name={name}
              value={value}
              checked={preference === value}
              onChange={() => setPreference(value)}
              className="sr-only"
            />
            <Icon className="size-5" aria-hidden="true" />
            {t(`theme.${value}`)}
          </label>
        ))}
      </div>
    </div>
  );
}
