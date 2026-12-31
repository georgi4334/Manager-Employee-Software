import { Search } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { cn } from '@/utils/cn';
import { useStaticEntries } from './entries';
import { PaletteGroup } from './palette-group';
import { PaletteHints } from './palette-hints';
import { groupOptions, paletteOptions, type PaletteOption } from './palette-options';
import { useDebouncedQuery } from './use-debounced-query';
import { usePaletteScopes, type PaletteScope } from './use-palette-scopes';
import { useRemoteSearch } from './use-remote-search';

/** The open search dialog: a text field that keeps the focus, scope chips and the list the arrow keys go through. */
export function PalettePanel({ state, onClose }: { state: string; onClose: () => void }) {
  const { t } = useTranslation('palette');
  const navigate = useNavigate();
  const ids = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const scopes = usePaletteScopes();
  const [scope, setScope] = useState<PaletteScope>('all');
  const q = useDebouncedQuery(text);
  const { people, projects, tasks, searching, failed } = useRemoteSearch(q, scope);
  const entries = useStaticEntries();

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    input.current?.focus();
    return () => {
      document.body.style.overflow = scroll;
      opener?.focus?.();
    };
  }, []);

  const options = useMemo(
    () => paletteOptions({ text, q, scope, entries, people, projects, tasks }),
    [text, entries, q, scope, people, projects, tasks],
  );

  const current = Math.min(active, Math.max(0, options.length - 1));
  const optionId = (index: number) => `${ids}-option-${index}`;

  useEffect(() => {
    document.getElementById(optionId(current))?.scrollIntoView?.({ block: 'nearest' });
  });

  const choose = (option: PaletteOption | undefined) => {
    if (!option) return;
    onClose();
    void navigate(option.to);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const last = options.length - 1;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive(current >= last ? 0 : current + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(current <= 0 ? last : current - 1);
    } else if (event.key === 'Home' && event.ctrlKey) {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End' && event.ctrlKey) {
      event.preventDefault();
      setActive(last);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(options[current]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'Tab') {
      // The input is the only stop: Tab and Shift+Tab switch the scope, the arrows move through the options.
      event.preventDefault();
      const at = scopes.indexOf(scope);
      const next = (at + (event.shiftKey ? -1 : 1) + scopes.length) % scopes.length;
      pickScope(scopes[next] ?? 'all', false);
    }
  };

  const pickScope = (next: PaletteScope, refocus: boolean) => {
    setScope(next);
    setActive(0);
    if (refocus) input.current?.focus();
  };

  const listId = `${ids}-list`;
  const typed = text.trim() !== '';
  const remoteScope = scope !== 'pages';
  const waiting = remoteScope && text.trim().length >= 2 && (searching || q !== text.trim());
  const status = waiting ? t('searching') : t('results', { count: options.length });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('title')}
      data-state={state}
      className="motion-pop menu-panel relative flex max-h-[80dvh] w-full max-w-xl flex-col p-0"
    >
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          ref={input}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={options.length > 0 ? optionId(current) : undefined}
          aria-label={t('label')}
          placeholder={t('placeholder')}
          maxLength={100}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className="min-h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
      </div>

      <div className="border-b border-border px-3 py-2">
        <div
          role="radiogroup"
          aria-label={t('scope.label')}
          className="-mx-1 flex gap-1.5 overflow-x-auto px-1"
        >
          {scopes.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={option === scope}
              tabIndex={-1}
              onClick={() => pickScope(option, true)}
              className={cn(
                'min-h-11 shrink-0 rounded-full border px-3.5 text-sm transition-colors md:min-h-8',
                option === scope
                  ? 'border-transparent bg-accent font-semibold text-accent-foreground'
                  : 'border-border text-muted-foreground hover:bg-surface-muted hover:text-foreground',
              )}
            >
              {t(`scope.${option}`)}
            </button>
          ))}
        </div>
        {!typed && <p className="px-1 pt-2 text-sm text-muted-foreground">{t('tip')}</p>}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {scope === 'all' ? status : `${t(`scope.${scope}`)}: ${status}`}
      </p>

      <div id={listId} role="listbox" aria-label={t('label')} className="overflow-y-auto p-2">
        {groupOptions(options).map((group) => (
          <PaletteGroup
            key={group.group}
            id={`${ids}-${group.group}`}
            group={group}
            query={text}
            current={current}
            optionId={optionId}
            onPoint={(index) => active !== index && setActive(index)}
            onChoose={choose}
          />
        ))}
        {options.length === 0 && !waiting && typed && (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t('empty')}</p>
        )}
        {waiting && <p className="px-3 py-2 text-sm text-muted-foreground">{t('searching')}</p>}
        {failed && !waiting && <p className="px-3 py-2 text-sm text-danger">{t('failed')}</p>}
      </div>

      <PaletteHints status={status} />
    </div>
  );
}
