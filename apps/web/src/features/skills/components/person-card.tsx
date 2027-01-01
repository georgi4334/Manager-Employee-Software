import type { PersonSkills, SkillCatalog } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { EmployeeAvatar } from '@/components/ui/employee-avatar';
import { cn } from '@/utils/cn';
import { LEVEL_TONE } from '../utils/level-tone';
import { cardSkills, type SkillFilter } from '../utils/people-search';
import { LevelBar } from './level-bar';

/** A person in the list: who, how many skills, and the best of them. The whole card opens all skills. */
export function PersonCard({
  person,
  catalog,
  filter,
  onOpen,
}: {
  person: PersonSkills;
  catalog: SkillCatalog;
  filter: SkillFilter | null;
  onOpen: () => void;
}) {
  const { t } = useTranslation('skills');
  const { firstName, lastName } = person.employee;
  const name = `${firstName} ${lastName}`;
  const { count, top } = cardSkills(catalog, person.ratings, filter);
  return (
    <li className="relative flex flex-col gap-3 rounded-xl glass glass-hover p-4">
      <div className="flex items-center gap-3">
        <EmployeeAvatar firstName={firstName} lastName={lastName} />
        <div className="min-w-0">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={onOpen}
            className="block max-w-full break-words text-left font-semibold after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-ring"
          >
            {name}
          </button>
          <p className="text-sm text-muted-foreground">
            {count === 0 ? t('people.none') : t('mine.count', { count })}
          </p>
        </div>
      </div>
      {top.length > 0 && (
        <ul
          aria-label={t('skillsOf', { name })}
          className="space-y-1.5 border-t border-border pt-3 text-sm"
        >
          {top.map((skill) => (
            <li key={skill.id}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 break-words">{skill.name}</span>
                <span className={cn('shrink-0 font-semibold', LEVEL_TONE[skill.level].text)}>
                  {t(`level.${skill.level}`)}
                </span>
              </div>
              {filter?.kind === 'skill' && <LevelBar level={skill.level} className="mt-2" />}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
