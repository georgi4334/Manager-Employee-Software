import type { SkillLevel } from '@intime/contracts';
import { UserCheck, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/tiles';
import { cn } from '@/utils/cn';
import { formatDate } from '@/utils/format';
import { useSkillErrors } from '../hooks/use-skill-errors';
import { LEVEL_TONE } from '../utils/level-tone';
import type { SkillItem } from '../utils/my-skills';
import { LevelBar } from './level-bar';
import { LevelPicker } from './level-picker';

/** One skill a person has: its name, the level in words, who rated it if it was somebody else, and the level bar. */
export function SkillRow({
  skill,
  canEdit,
  autoFocus,
  error,
  onChange,
  onRemove,
}: {
  skill: SkillItem;
  canEdit: boolean;
  /** Just added: the keyboard goes on to its level. */
  autoFocus: boolean;
  error: Error | null;
  onChange: (level: SkillLevel) => void;
  onRemove: () => void;
}) {
  const { t, i18n } = useTranslation('skills');
  const errors = useSkillErrors();
  const [pointed, setPointed] = useState<SkillLevel | null>(null);
  const word = pointed ?? skill.level;
  const by = skill.ratedBy && {
    name: skill.ratedBy.name,
    date: formatDate(skill.ratedBy.at, i18n.resolvedLanguage ?? 'en'),
  };
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 break-words font-medium">{skill.name}</p>
        <p
          className={cn(
            'shrink-0 text-sm',
            word === skill.level ? 'font-semibold' : 'font-medium',
            word !== null && LEVEL_TONE[word].text,
          )}
        >
          {word === null ? t('chooseLevel') : t(`level.${word}`)}
        </p>
      </div>
      {skill.description && (
        <p className="break-words text-sm text-muted-foreground">{skill.description}</p>
      )}
      {(skill.archived || by) && (
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          {skill.archived && <Chip className="border border-border">{t('archived')}</Chip>}
          {by && (
            <span className="flex min-w-0 items-center gap-1.5" title={t('assessed.by', by)}>
              <UserCheck className="size-4 shrink-0" aria-hidden="true" />
              <span className="sr-only">{t('assessed.by', by)}</span>
              <span aria-hidden="true" className="min-w-0 break-words">
                {t('assessed.short', by)}
              </span>
            </span>
          )}
        </p>
      )}
      <div className="flex min-h-11 items-center gap-2">
        {/* The server takes no new level for an archived skill. */}
        {canEdit && !skill.archived ? (
          <LevelPicker
            skill={skill.name}
            level={skill.level}
            pointed={pointed}
            autoFocus={autoFocus}
            onPoint={setPointed}
            onChange={onChange}
          />
        ) : (
          <LevelBar
            level={skill.level}
            className={cn('min-w-0 flex-1', skill.archived && 'opacity-60')}
          />
        )}
        {canEdit && (
          <Button
            variant="ghost"
            size="icon"
            className="-mr-3 shrink-0 text-muted-foreground"
            aria-label={t('remove', { skill: skill.name })}
            title={t('remove', { skill: skill.name })}
            onClick={onRemove}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        )}
      </div>
      {error && <Alert tone="danger">{errors.apiError(error)}</Alert>}
    </li>
  );
}
