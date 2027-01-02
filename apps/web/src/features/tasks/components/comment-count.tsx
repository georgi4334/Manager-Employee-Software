import { MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/utils/format';

/** The speech bubble of a card with the number of comments; nothing when there are none. */
export function CommentCount({ count }: { count: number }) {
  const { t, i18n } = useTranslation('tasks');
  if (!count) return null;
  const words = t('card.comments', { count });
  return (
    <span
      title={words}
      className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground"
    >
      <MessageCircle className="size-4" aria-hidden="true" />
      <span aria-hidden="true">{formatNumber(count, i18n.resolvedLanguage ?? 'en')}</span>
      <span className="sr-only">{words}</span>
    </span>
  );
}
