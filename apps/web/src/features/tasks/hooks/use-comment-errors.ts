import { useTranslation } from 'react-i18next';
import { useMessages } from '@/hooks/use-messages';
import { isApiError } from '@/lib/api-error';

/** Why a comment was refused, in words. */
export function useCommentErrors() {
  const { t } = useTranslation('tasks');
  const messages = useMessages();
  return (error: unknown): string | undefined => {
    if (!error) return undefined;
    const stranger =
      isApiError(error, 'VALIDATION_FAILED') &&
      error.details?.some((detail) => detail.code === 'unknown_employee');
    if (stranger) return t('comments.problem.unknownEmployee');
    return isApiError(error, 'NOT_FOUND') ? t('comments.problem.gone') : messages.apiError(error);
  };
}
