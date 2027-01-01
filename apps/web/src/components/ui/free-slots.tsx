import type { FindTimeResponse } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { formatDay } from '@/utils/format';
import { Button } from './button';

/** The times "Find a time" suggests, one tap each (slots only; the server never says why anyone is busy). */
export function FreeSlots({
  slots,
  onPick,
}: {
  slots: FindTimeResponse['slots'];
  onPick: (slot: FindTimeResponse['slots'][number]) => void;
}) {
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  if (slots.length === 0) return <p className="text-sm">{t('findTime.none')}</p>;
  return (
    <ul className="flex flex-wrap gap-2" aria-label={t('findTime.results')}>
      {slots.map((slot) => (
        <li key={`${slot.date}${slot.startTime}`}>
          <Button type="button" variant="secondary" onClick={() => onPick(slot)}>
            {t('findTime.slot', {
              date: formatDay(slot.date, language, {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              }),
              start: slot.startTime,
              end: slot.endTime,
            })}
          </Button>
        </li>
      ))}
    </ul>
  );
}
