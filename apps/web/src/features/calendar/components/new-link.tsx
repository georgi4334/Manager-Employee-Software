import { CALENDAR_LINK_PARTS, type CalendarLinkKind } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { useCreateCalendarLink } from '../api/create-calendar-link';
import { LinkParts } from './link-parts';

/** Connecting a calendar: everything is on at first. */
export function NewLink({
  kind,
  onCancel,
  onCreated,
}: {
  kind: CalendarLinkKind;
  onCancel: () => void;
  onCreated: (address: string) => void;
}) {
  const { t } = useTranslation('calendar');
  const create = useCreateCalendarLink();
  return (
    <LinkParts
      kind={kind}
      parts={CALENDAR_LINK_PARTS}
      action={t('connect.create')}
      sending={create.isPending}
      error={create.error}
      onCancel={onCancel}
      onSubmit={(parts) =>
        create.mutate({ kind, parts }, { onSuccess: ({ address }) => onCreated(address) })
      }
    />
  );
}
