import { useTranslation } from 'react-i18next';
import { useMessages } from '@/hooks/use-messages';
import { isApiError } from '@/lib/api-error';

/** API errors for the requests: somebody was faster, a kind is off, a name is taken or the list is full. */
export function useRequestErrors() {
  const { t } = useTranslation('requests');
  const messages = useMessages();
  return {
    apiError(error: unknown): string {
      if (isApiError(error, 'CONFLICT')) {
        const field = error.params?.field;
        if (field === 'status' || field === 'name' || field === 'limit') return t(`rule.${field}`);
      }
      if (isApiError(error, 'VALIDATION_FAILED')) {
        const codes = error.details?.map((d) => d.code) ?? [];
        if (codes.includes('unknown_kind')) return t('rule.unknown_kind');
        if (codes.includes('unknown_employee')) return t('rule.unknown_employee');
      }
      return messages.apiError(error);
    },
  };
}
