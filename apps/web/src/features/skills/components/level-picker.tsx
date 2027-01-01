import { SKILL_LEVELS, type SkillLevel } from '@intime/contracts';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { LevelPart } from './level-bar';

/**
 * A level bar to set: one tap on a part fills the bar up to it. Pointing at a part with the mouse shows what it
 * would become. Each part is as high as a finger (44px), only its drawing is slim.
 */
export function LevelPicker({
  skill,
  level,
  pointed,
  autoFocus = false,
  onPoint,
  onChange,
}: {
  skill: string;
  level: SkillLevel | null;
  /** The part under the mouse; the row writes its name. */
  pointed: SkillLevel | null;
  autoFocus?: boolean;
  onPoint: (level: SkillLevel | null) => void;
  onChange: (level: SkillLevel) => void;
}) {
  const { t } = useTranslation('skills');
  const name = useId();
  const now = level ?? 0;
  const next = pointed ?? now;
  const fill = (step: SkillLevel) => {
    if (step <= Math.min(now, next)) return 'fill';
    return step <= Math.max(now, next) ? 'preview' : 'empty';
  };

  return (
    <div
      role="radiogroup"
      aria-label={t('levelOf', { skill })}
      className="flex min-w-0 flex-1 gap-0.5"
      onPointerLeave={() => onPoint(null)}
    >
      {SKILL_LEVELS.map((step) => (
        <label
          key={step}
          className="relative flex min-h-11 flex-1 cursor-pointer items-center"
          onPointerEnter={(event) => {
            if (event.pointerType !== 'touch') onPoint(step);
          }}
        >
          <input
            type="radio"
            className="peer sr-only"
            name={name}
            value={step}
            aria-label={t(`level.${step}`)}
            checked={level === step}
            autoFocus={autoFocus && step === (level ?? SKILL_LEVELS[0])}
            onChange={() => {
              onPoint(null);
              onChange(step);
            }}
          />
          <LevelPart
            step={step}
            level={pointed ?? level}
            fill={fill(step)}
            className="peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring"
          />
        </label>
      ))}
    </div>
  );
}
