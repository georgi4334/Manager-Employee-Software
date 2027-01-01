import { SKILL_LEVELS, type SkillLevel } from '@intime/contracts';
import { cn } from '@/utils/cn';
import { LEVEL_TONE } from '../utils/level-tone';

/** One of the five parts of a level bar. The whole bar has the colour of its level. */
export function LevelPart({
  step,
  fill,
  level,
  className,
}: {
  step: SkillLevel;
  fill: 'fill' | 'preview' | 'empty';
  level: SkillLevel | null;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'block h-2 min-w-0 flex-1 transition-colors',
        step === SKILL_LEVELS[0] && 'rounded-l-full',
        step === SKILL_LEVELS.at(-1) && 'rounded-r-full',
        fill === 'empty' || level === null ? 'bg-border' : LEVEL_TONE[level][fill],
        className,
      )}
    />
  );
}

/** A level to look at, without numbers; the word stands beside it. */
export function LevelBar({ level, className }: { level: SkillLevel | null; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('flex gap-0.5', className)}>
      {SKILL_LEVELS.map((step) => (
        <LevelPart
          key={step}
          step={step}
          level={level}
          fill={level !== null && step <= level ? 'fill' : 'empty'}
        />
      ))}
    </span>
  );
}
