import type { Holiday } from '@intime/contracts';
import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { DateTile } from '@/components/ui/date-tile';
import { formatCountry, formatDay } from '@/utils/format';
import { useHolidayName } from '../utils/names';

/** One day off; only the company's own days can be deleted. */
export function HolidayRow({
  holiday,
  weekend,
  onDelete,
}: {
  holiday: Holiday;
  weekend: boolean;
  onDelete: () => void;
}) {
  const { t, i18n } = useTranslation('leave');
  const language = i18n.resolvedLanguage ?? 'en';
  const name = useHolidayName()(holiday);
  const company = holiday.id !== null;
  const facts = [
    company && t('settings.holidays.companyDay'),
    holiday.halfDay && t('settings.holidays.halfDay'),
    weekend && t('settings.holidays.weekend'),
    company && holiday.country && formatCountry(holiday.country, language),
  ].filter(Boolean);

  return (
    <li className="flex items-center gap-3">
      <DateTile date={holiday.date} tinted={company} />
      <div className="min-w-0 flex-1">
        <p className="sr-only">{formatDay(holiday.date, language, { dateStyle: 'full' })}</p>
        <p className="break-words text-sm font-medium">{name}</p>
        {facts.length > 0 && <p className="text-xs text-muted-foreground">{facts.join(', ')}</p>}
      </div>
      {company && (
        <Button
          variant="ghost"
          size="icon"
          aria-haspopup="dialog"
          aria-label={t('settings.holidays.deleteNamed', { name })}
          onClick={onDelete}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      )}
    </li>
  );
}
