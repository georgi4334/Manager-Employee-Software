import { CheckCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/ui/button';
import type { NotificationActions } from './hooks';

export function MarkAllReadButton({
  unread,
  actions,
  variant = 'secondary',
}: {
  unread: number;
  actions: NotificationActions;
  variant?: 'secondary' | 'ghost';
}) {
  const { t } = useTranslation('notifications');
  return (
    <Button
      variant={variant}
      className="shrink-0 px-3"
      title={t('markAllReadHint')}
      disabled={unread === 0 || actions.markingAll}
      onClick={actions.markAllRead}
    >
      <CheckCheck className="size-4" aria-hidden="true" />
      {t('markAllRead')}
    </Button>
  );
}
