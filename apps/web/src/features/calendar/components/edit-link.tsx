import type { CalendarLink } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { useUpdateCalendarLink } from '../api/update-calendar-link';
import { LinkParts } from './link-parts';

/** Another choice for a connected calendar; its address stays. */
export function EditLink({ link, onDone }: { link: CalendarLink; onDone: () => void }) {
  const { t } = useTranslation('calendar');
  const update = useUpdateCalendarLink(link.id);
  return (
    <LinkParts
      kind={link.kind}
      parts={link.parts}
      action={t('connect.save')}
      sending={update.isPending}
      error={update.error}
      onCancel={onDone}
      onSubmit={(parts) => update.mutate({ parts }, { onSuccess: onDone })}
    />
  );
}
