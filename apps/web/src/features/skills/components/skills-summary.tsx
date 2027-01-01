import { useTranslation } from 'react-i18next';
import { Card, CardTitle } from '@/components/ui/card';
import { Chip } from '@/components/ui/tiles';
import { cn } from '@/utils/cn';
import { LEVEL_TONE } from '../utils/level-tone';
import type { SkillSummary } from '../utils/my-skills';
import { LevelGuide } from './level-guide';

/** The head of "My skills": how many skills the person has, and what they are best at. */
export function SkillsSummary({ summary }: { summary: SkillSummary }) {
  const { t } = useTranslation('skills');
  const { count, strongest } = summary;
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <CardTitle>{count === 0 ? t('mine.none') : t('mine.total', { count })}</CardTitle>
          {count === 0 && <p className="mt-1 text-sm">{t('mine.start')}</p>}
        </div>
        <LevelGuide />
      </div>
      {strongest.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <h3 id="strongest-skills" className="mr-1 text-sm font-medium">
            {t('mine.strongest')}
          </h3>
          <ul aria-labelledby="strongest-skills" className="flex min-w-0 flex-wrap gap-2">
            {strongest.map((skill) => (
              <li key={skill.id} className="min-w-0">
                <Chip className="max-w-full gap-2 border border-border py-1 text-sm">
                  <span
                    aria-hidden="true"
                    className={cn('size-2 shrink-0 rounded-full', LEVEL_TONE[skill.level].fill)}
                  />
                  <span className="min-w-0 break-words">
                    {t('mine.strength', { skill: skill.name, level: t(`level.${skill.level}`) })}
                  </span>
                </Chip>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
