import { Plus } from 'lucide-react';
import type { KeyboardEvent, RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { formatList } from '@/utils/format';
import type { SkillNames } from '../hooks/use-skill-names';
import { RemovablePill } from './removable-pill';

/** The skills to add: Enter, a comma or the plus turns what is typed into a pill. */
export function SkillNamesField({
  names,
  box,
  input,
  error,
  autoFocus,
  onRemove,
}: {
  names: readonly string[];
  box: SkillNames;
  input: RefObject<HTMLInputElement | null>;
  error?: string;
  autoFocus: boolean;
  onRemove: (name: string) => void;
}) {
  const { t, i18n } = useTranslation(['skills', 'errors']);
  const { text, tooLong, take, type } = box;
  const known = box.known.map((skill) =>
    skill.archived ? t('catalog.archivedName', { name: skill.name }) : skill.name,
  );

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // An empty box leaves Enter to the form.
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || !text.trim()) return;
    event.preventDefault();
    take();
  };

  return (
    <div className="space-y-2">
      <Field
        label={t('catalog.skills')}
        hint={t('catalog.skillsHint')}
        // What the catalog has already is said below and needs no correction.
        error={tooLong ? t('errors:validation.tooLong') : known.length > 0 ? undefined : error}
      >
        {(field) => (
          <div className="flex gap-2">
            <Input
              {...field}
              ref={input}
              value={text}
              autoComplete="off"
              enterKeyHint="next"
              data-autofocus={autoFocus ? '' : undefined}
              onChange={(event) => type(event.target.value)}
              onKeyDown={onKeyDown}
              onPaste={(event) => {
                // A box of one line would glue the lines of a pasted list together.
                const pasted = event.clipboardData.getData('text');
                if (!/[\n\t]/.test(pasted.trim())) return;
                event.preventDefault();
                take(`${text}${pasted}`);
              }}
            />
            <Button
              variant="secondary"
              size="icon"
              className="shrink-0"
              aria-label={t('catalog.next')}
              disabled={!text.trim()}
              onClick={() => {
                take();
                input.current?.focus();
              }}
            >
              <Plus className="size-5" aria-hidden="true" />
            </Button>
          </div>
        )}
      </Field>
      <p role="status" className={known.length > 0 ? 'break-words text-sm font-medium' : 'sr-only'}>
        {known.length > 0 && t('catalog.known', { names: formatList(known, i18n.language) })}
      </p>
      {names.length > 0 && (
        <ul aria-label={t('catalog.toAdd')} className="flex flex-wrap gap-2">
          {names.map((name) => (
            <li key={name} className="min-w-0 max-w-full">
              <RemovablePill
                text={name}
                label={t('remove', { skill: name })}
                onRemove={() => {
                  onRemove(name);
                  input.current?.focus();
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
