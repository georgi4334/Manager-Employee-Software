import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { formatDay } from '@/utils/format';

/** How many years before and after the shown one the drop-down offers. */
const YEARS_AROUND = 5;

const SELECT_CLASS =
  'w-auto border-transparent bg-transparent px-2 text-xl font-semibold hover:bg-surface-muted md:text-xl';

/** The period of a view and the ways to move: a month is picked by name, every view steps with the arrows. */
export function CalendarHeader({
  title,
  month,
  filter,
  onMonth,
  onStep,
  onToday,
}: {
  title: string;
  /** The first day of the shown month (month view), else null. */
  month: string | null;
  filter: ReactNode;
  onMonth: (date: string) => void;
  onStep: (direction: -1 | 1) => void;
  onToday: () => void;
}) {
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  const year = Number(month?.slice(0, 4));
  const monthPart = month?.slice(5, 7) ?? '';

  return (
    <div className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p className={month ? 'sr-only' : 'text-xl font-semibold'} aria-live="polite">
        {title}
      </p>
      {month && (
        <div className="-ml-2 flex items-center gap-1">
          <Select
            aria-label={t('views.month')}
            className={SELECT_CLASS}
            value={monthPart}
            onChange={(event) => onMonth(`${month.slice(0, 4)}-${event.target.value}-01`)}
          >
            {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((value) => (
              <option key={value} value={value}>
                {formatDay(`2024-${value}-01`, language, { month: 'long' })}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('nav.year')}
            className={SELECT_CLASS}
            value={year}
            onChange={(event) => onMonth(`${event.target.value}-${monthPart}-01`)}
          >
            {Array.from({ length: YEARS_AROUND * 2 + 1 }, (_, i) => year - YEARS_AROUND + i).map(
              (value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ),
            )}
          </Select>
        </div>
      )}
      <div className="flex w-full flex-wrap items-center gap-2 lg:ml-auto lg:w-auto">
        {filter}
        <Button variant="secondary" onClick={onToday}>
          {t('nav.today')}
        </Button>
        <div className="ml-auto flex">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('nav.previous')}
            onClick={() => onStep(-1)}
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" aria-label={t('nav.next')} onClick={() => onStep(1)}>
            <ChevronRight className="size-5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
