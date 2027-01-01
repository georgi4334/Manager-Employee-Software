import { ONE_ON_ONE_MODES, type OneOnOneMode } from '@intime/contracts';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Segment, Segments } from '@/components/ui/segments';

/** Whether a new time or a cancellation is for this meeting only, or for all later ones of the series too. */
export function SeriesChoice({
  value,
  onChange,
  hint,
}: {
  value: OneOnOneMode;
  onChange: (mode: OneOnOneMode) => void;
  /** What happens to the later ones. */
  hint: string;
}) {
  const { t } = useTranslation('meetings');
  const name = useId();
  return (
    <div className="space-y-1.5">
      <Segments legend={t('series.legend')}>
        {ONE_ON_ONE_MODES.map((mode) => (
          <Segment
            key={mode}
            name={name}
            value={mode}
            checked={value === mode}
            onChange={() => onChange(mode)}
          >
            {t(`series.${mode}`)}
          </Segment>
        ))}
      </Segments>
      {value === 'following' && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}
