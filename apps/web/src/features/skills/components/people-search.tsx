import type { SkillCatalog } from '@intime/contracts';
import { useId, useState, type KeyboardEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { SearchField } from '@/components/ui/search-field';
import { usePopup } from '@/hooks/use-popup';
import { suggestions, type Suggestion } from '../utils/people-search';
import { SuggestionGroup } from './suggestion-group';

const KINDS = ['skill', 'category', 'person'] as const;

/** One box for names and skills: what is typed filters the names below, and suggests skills, categories and people. */
export function PeopleSearch({
  catalog,
  people,
  text,
  inputRef,
  onText,
  onPick,
}: {
  catalog: SkillCatalog;
  people: readonly { id: string; firstName: string; lastName: string }[];
  text: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onText: (text: string) => void;
  onPick: (suggestion: Suggestion) => void;
}) {
  const { t } = useTranslation('skills');
  const { open, setOpen, presence, root, onBlur } = usePopup();
  const [active, setActive] = useState(0);
  const ids = useId();
  const options = suggestions(catalog, people, text);
  const shown = open && options.length > 0;
  const current = Math.min(active, options.length - 1);
  const optionId = (option: Suggestion) => `${ids}-${option.kind}-${option.id}`;

  const pick = (option: Suggestion) => {
    setOpen(false);
    onPick(option);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (options.length === 0) return;
      event.preventDefault();
      if (!shown) return setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = (current + step + options.length) % options.length;
      setActive(next);
      document.getElementById(optionId(options[next]!))?.scrollIntoView?.({ block: 'nearest' });
    } else if (event.key === 'Enter' && shown) {
      event.preventDefault();
      pick(options[current]!);
    } else if (event.key === 'Escape' && shown) {
      event.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div ref={root} className="relative" onBlur={onBlur}>
      <SearchField
        label={t('search')}
        value={text}
        inputRef={inputRef}
        onChange={(next) => {
          onText(next);
          setActive(0);
          setOpen(next.trim() !== '');
        }}
        combobox={{
          expanded: shown,
          listId: `${ids}-list`,
          activeId: shown ? optionId(options[current]!) : undefined,
          onKeyDown,
        }}
      />
      {presence.mounted && options.length > 0 && (
        <div
          id={`${ids}-list`}
          role="listbox"
          aria-label={t('people.suggestions')}
          data-state={presence.state}
          // The cursor stays in the box.
          onMouseDown={(event) => event.preventDefault()}
          className="motion-pop menu-panel absolute inset-x-0 top-full z-20 mt-1.5 max-h-[min(28rem,45dvh)] overflow-y-auto"
        >
          {KINDS.map((kind) => (
            <SuggestionGroup
              key={kind}
              id={`${ids}-${kind}`}
              label={t(`people.kinds.${kind}`)}
              options={options.filter((option) => option.kind === kind)}
              active={options[current]}
              optionId={optionId}
              onPoint={(option) => setActive(options.indexOf(option))}
              onPick={pick}
            />
          ))}
        </div>
      )}
      <p role="status" className="sr-only">
        {shown && t('people.found', { count: options.length })}
      </p>
    </div>
  );
}
