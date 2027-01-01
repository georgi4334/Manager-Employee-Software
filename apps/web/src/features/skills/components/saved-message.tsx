import { useTranslation } from 'react-i18next';
import type { LevelChange, SkillGroup } from '../utils/my-skills';

/** Says aloud what was saved; on the screen the bar shows it. */
export function SavedMessage({
  saved,
  groups,
}: {
  saved: LevelChange | null;
  groups: readonly SkillGroup[];
}) {
  const { t } = useTranslation('skills');
  const skill = groups.flatMap((g) => g.skills).find((s) => s.id === saved?.skillId)?.name;
  return (
    <p role="status" className="sr-only">
      {saved &&
        skill &&
        (saved.level === null
          ? t('removed', { skill })
          : t('saved', { skill, level: t(`level.${saved.level}`) }))}
    </p>
  );
}
