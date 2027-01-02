import { todayIn } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { useTimeZone } from '@/hooks/use-today';
import { formatDate } from '@/utils/format';

/** When it was written, where the person is: only the time today, else the day with it. */
export function ActivityTime({ at, className }: { at: string; className?: string }) {
  const { t, i18n } = useTranslation('tasks');
  const language = i18n.resolvedLanguage ?? 'en';
  const timeZone = useTimeZone();
  const time = formatDate(at, language, { timeStyle: 'short', timeZone });
  const full = formatDate(at, language, { dateStyle: 'medium', timeStyle: 'short', timeZone });
  const isToday = todayIn(timeZone, new Date(at)) === todayIn(timeZone);
  return (
    <time dateTime={at} title={full} className={className}>
      {isToday ? t('comments.today', { time }) : full}
    </time>
  );
}
