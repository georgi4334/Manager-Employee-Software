import { useTranslation } from 'react-i18next';
import type { InboxItem } from '@/app/inbox/use-inbox';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { initials } from '@/components/ui/tiles';
import { useRespond } from '@/features/calendar/api/respond-to-event';
import { useMessages } from '@/hooks/use-messages';
import { formatDay } from '@/utils/format';
import { nameOf } from './kinds';
import { Shell } from './row';

export function InvitationRow({
  item,
  onDone,
}: {
  item: Extract<InboxItem, { kind: 'invitation' }>;
  onDone: (text: string) => void;
}) {
  const { t, i18n } = useTranslation('inbox');
  const language = i18n.resolvedLanguage ?? 'en';
  const messages = useMessages();
  const { event } = item;
  const respond = useRespond(event.id);
  const date = formatDay(event.occurrenceDate, language, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const when =
    event.allDay || !event.startTime
      ? date
      : t('invitation.time', { date, from: event.startTime, to: event.endTime ?? '' });
  const answer = (response: 'accepted' | 'tentative' | 'declined') =>
    respond.mutate(response, { onSuccess: () => onDone(t('done.answered')) });
  return (
    <Shell
      who={initials(event.owner.firstName, event.owner.lastName)}
      title={t('invitation.title', { title: event.title, name: nameOf(event.owner) })}
      meta={when}
      age={null}
      actions={
        <>
          <Button
            disabled={respond.isPending}
            aria-label={t('invitation.acceptOf', { title: event.title })}
            onClick={() => answer('accepted')}
          >
            {t('invitation.accept')}
          </Button>
          <Button
            variant="secondary"
            disabled={respond.isPending}
            aria-label={t('invitation.maybeOf', { title: event.title })}
            onClick={() => answer('tentative')}
          >
            {t('invitation.maybe')}
          </Button>
          <Button
            variant="secondary"
            disabled={respond.isPending}
            aria-label={t('invitation.declineOf', { title: event.title })}
            onClick={() => answer('declined')}
          >
            {t('invitation.decline')}
          </Button>
        </>
      }
      error={respond.error && <Alert tone="danger">{messages.apiError(respond.error)}</Alert>}
    />
  );
}
