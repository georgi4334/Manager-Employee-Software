import { useTranslation } from 'react-i18next';
import { useMessages } from '@/hooks/use-messages';
import { isApiError } from '@/lib/api-error';

const RULES = [
  'no_manager',
  'unknown_employee',
  'nonexistent_time',
  'not_participant',
  'too_many',
  'series_in_past',
] as const;
type Rule = (typeof RULES)[number];

/** What a conflict is about: the meeting was cancelled, is over, or has just changed, or the two already repeat. */
const CONFLICTS = {
  status: 'cancelled',
  held: 'held',
  changed: 'changed',
  series: 'series',
} as const;
const isConflict = (field: unknown): field is keyof typeof CONFLICTS =>
  typeof field === 'string' && field in CONFLICTS;

/** API errors for the 1:1 screens: a missing manager or a time that does not exist says what is wrong. */
export function useMeetingErrors() {
  const { t } = useTranslation('meetings');
  const messages = useMessages();
  return {
    apiError(error: unknown): string {
      if (isApiError(error, 'VALIDATION_FAILED')) {
        const rule = error.details
          ?.map((d) => d.code)
          .find((c): c is Rule => RULES.includes(c as Rule));
        if (rule) return t(`rule.${rule}`);
      }
      if (isApiError(error, 'CONFLICT') && isConflict(error.params?.field)) {
        return t(`rule.${CONFLICTS[error.params.field]}`);
      }
      return messages.apiError(error);
    },
  };
}
