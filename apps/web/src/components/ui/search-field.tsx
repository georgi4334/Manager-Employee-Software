import { Search, X } from 'lucide-react';
import { useRef, type KeyboardEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/cn';
import { Input } from './input';

interface SearchFieldProps {
  /** The accessible name and the placeholder. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  /** The box belongs to a list of suggestions (an ARIA combobox). Its keys come first, e.g. Escape closes the list. */
  combobox?: {
    expanded: boolean;
    listId: string;
    activeId?: string;
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  };
}

/** A search box with its icon and, once something is typed, a button that empties it (Escape does the same). */
export function SearchField({
  label,
  value,
  onChange,
  className,
  inputRef,
  combobox,
}: SearchFieldProps) {
  const { t } = useTranslation('common');
  const ownRef = useRef<HTMLInputElement>(null);
  const input = inputRef ?? ownRef;
  return (
    <div className={cn('relative', className)}>
      <Search
        className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        ref={input}
        // A combobox has to be a plain text box.
        {...(combobox
          ? {
              type: 'text',
              role: 'combobox',
              autoComplete: 'off',
              'aria-autocomplete': 'list',
              'aria-expanded': combobox.expanded,
              'aria-controls': combobox.expanded ? combobox.listId : undefined,
              'aria-activedescendant': combobox.activeId,
            }
          : { type: 'search' })}
        // The browser's own clear icon is hidden: ours looks the same everywhere and is large enough to touch.
        className="rounded-xl pl-10 pr-11 [&::-webkit-search-cancel-button]:appearance-none"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          combobox?.onKeyDown(event);
          if (event.defaultPrevented) return;
          if (event.key !== 'Escape' || value === '') return;
          event.preventDefault();
          event.stopPropagation();
          onChange('');
        }}
      />
      {value !== '' && (
        <button
          type="button"
          aria-label={t('clearSearch')}
          onClick={() => {
            onChange('');
            input.current?.focus();
          }}
          className="absolute right-0 top-0 grid size-11 place-items-center rounded-xl text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
