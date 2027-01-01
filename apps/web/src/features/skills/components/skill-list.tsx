import type { SkillLevel } from '@intime/contracts';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/cn';
import { splitSkills, type LevelChange, type SkillGroup } from '../utils/my-skills';
import { SkillRow } from './skill-row';

/** A category: the skills the person has, and the others as pills to add. */
export function SkillList({
  group,
  labelledBy,
  canEdit,
  failed,
  onChange,
}: {
  group: SkillGroup;
  labelledBy: string;
  canEdit: boolean;
  failed: { skillId: string; error: Error } | null;
  onChange: (change: LevelChange) => void;
}) {
  const { t } = useTranslation('skills');
  // Added on this visit, perhaps still without a level: nothing is saved before one is chosen.
  const [added, setAdded] = useState<readonly string[]>([]);
  // Went from a pill to a row or back: the keyboard goes along.
  const [moved, setMoved] = useState<string | null>(null);
  const { own, others } = splitSkills(group.skills, added);

  const add = (id: string) => {
    setAdded([...added, id]);
    setMoved(id);
  };
  const remove = (id: string, level: SkillLevel | null) => {
    setAdded(added.filter((other) => other !== id));
    setMoved(id);
    if (level !== null) onChange({ skillId: id, level: null });
  };

  return (
    <>
      {own.length > 0 && (
        <ul aria-labelledby={labelledBy} className="divide-y divide-border">
          {own.map((skill) => (
            <SkillRow
              key={skill.id}
              skill={skill}
              canEdit={canEdit}
              autoFocus={moved === skill.id}
              error={failed?.skillId === skill.id ? failed.error : null}
              onChange={(level) => onChange({ skillId: skill.id, level })}
              onRemove={() => remove(skill.id, skill.level)}
            />
          ))}
        </ul>
      )}
      {canEdit && others.length > 0 && (
        <ul
          aria-label={t('addTo', { category: group.name })}
          className={cn(
            'flex flex-wrap gap-x-2',
            own.length > 0 && 'mt-2 border-t border-border pt-2',
          )}
        >
          {others.map((skill) => (
            <li key={skill.id} className="min-w-0">
              <button
                type="button"
                aria-label={t('add', { skill: skill.name })}
                title={skill.description ?? undefined}
                autoFocus={moved === skill.id}
                onClick={() => add(skill.id)}
                className="group flex min-h-11 max-w-full items-center rounded-full"
              >
                <span className="flex min-w-0 items-center gap-1.5 rounded-full border border-dashed border-primary py-1 pl-2.5 pr-3 text-left text-sm font-medium transition-colors group-hover:bg-accent group-hover:text-accent-foreground">
                  <Plus className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="min-w-0 break-words">{skill.name}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
