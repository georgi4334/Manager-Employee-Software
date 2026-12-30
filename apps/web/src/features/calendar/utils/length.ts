import { useTranslation } from 'react-i18next';

/** "45 min", "1 h", "1 h 15 min". */
export function useLengthText() {
  const { t } = useTranslation('calendar');
  return ({ hours, minutes }: { hours: number; minutes: number }): string =>
    hours === 0
      ? t('length.minutes', { minutes })
      : minutes === 0
        ? t('length.hours', { hours })
        : t('length.both', { hours, minutes });
}
