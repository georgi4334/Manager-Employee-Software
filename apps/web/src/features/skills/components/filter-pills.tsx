import { SKILL_LEVELS } from '@intime/contracts';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ChoiceMenu } from '@/components/ui/choice-menu';
import type { SkillFilter } from '../utils/people-search';

/** What the list is narrowed to: the skill or category, and for a skill from which level on. */
export function FilterPills({
  filter,
  minLevel,
  onClear,
  onMinLevel,
}: {
  filter: SkillFilter;
  minLevel: string;
  onClear: () => void;
  onMinLevel: (level: string) => void;
}) {
  const { t } = useTranslation('skills');
  return (
    <>
      <button
        type="button"
        aria-label={t('people.removeFilter', { name: filter.name })}
        onClick={onClear}
        className="flex min-h-11 min-w-0 items-center gap-2 rounded-full bg-accent px-4 text-left text-sm font-semibold text-accent-foreground"
      >
        <span className="min-w-0 break-words">{filter.name}</span>
        <X className="size-4 shrink-0" aria-hidden="true" />
      </button>
      {filter.kind === 'skill' && (
        <ChoiceMenu
          pill
          label={t('people.level')}
          value={minLevel}
          options={[
            { value: '', label: t('people.anyLevel') },
            // From the lowest level on is any level, and nothing is above the highest.
            ...SKILL_LEVELS.slice(1).map((level) => ({
              value: String(level),
              label:
                level === SKILL_LEVELS.at(-1)
                  ? t(`level.${level}`)
                  : t('people.fromLevel', { level: t(`level.${level}`) }),
            })),
          ]}
          onChange={onMinLevel}
        />
      )}
    </>
  );
}
