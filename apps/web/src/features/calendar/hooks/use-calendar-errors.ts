import { MAX_CALENDAR_LINKS } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { useMessages } from '@/hooks/use-messages';
import { isApiError } from '@/lib/api-error';

/** API errors for the calendar screens: a time lost to the clock change says exactly that. */
export function useCalendarErrors() {
  const { t } = useTranslation('calendar');
  const messages = useMessages();
  return {
    apiError(error: unknown): string {
      if (
        isApiError(error, 'VALIDATION_FAILED') &&
        error.details?.some((d) => d.code === 'nonexistent_time')
      ) {
        return t('rule.nonexistent_time');
      }
      if (isApiError(error, 'CONFLICT') && error.params?.field === 'limit') {
        return t('connect.full', { max: MAX_CALENDAR_LINKS });
      }
      return messages.apiError(error);
    },
  };
}
