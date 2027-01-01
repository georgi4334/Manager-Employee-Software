import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/modal';
import { Segment, Segments } from '@/components/ui/segments';
import { EventForm } from '@/features/calendar/components/event-form';
import { useMeetingPeople } from '@/features/one-on-ones/api/get-meeting-people';
import { ScheduleForm } from '@/features/one-on-ones/components/schedule-form';

const KINDS = ['event', 'one_on_one'] as const;
type Kind = (typeof KINDS)[number];

interface NewEntryDialogProps {
  open: boolean;
  /** The picked day, and the times an entry starts with. */
  date: string;
  times: { startTime: string; endTime: string };
  /** Holds 1:1s; the switch shows only when there is also somebody to meet. */
  canMeet: boolean;
  onClose: () => void;
  /** Something was added; the text says what. */
  onAdded: (message: string) => void;
}

/** "New event": an event, or a 1:1 with the form of the 1:1 page. */
export function NewEntryDialog({
  open,
  date,
  times,
  canMeet,
  onClose,
  onAdded,
}: NewEntryDialogProps) {
  const { t } = useTranslation(['calendar', 'meetings']);
  const people = useMeetingPeople(canMeet);
  const [kind, setKind] = useState<Kind>('event');
  const others = people.data?.items ?? [];
  const meeting = kind === 'one_on_one' && others.length > 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={meeting ? t('meetings:form.title') : t('form.newTitle')}
    >
      {others.length > 0 && (
        <Segments legend={t('event.kind.label')}>
          {KINDS.map((name) => (
            <Segment
              key={name}
              name="entry-kind"
              value={name}
              checked={kind === name}
              onChange={() => setKind(name)}
            >
              {t(`event.kind.${name}`)}
            </Segment>
          ))}
        </Segments>
      )}
      {meeting ? (
        <ScheduleForm
          people={others}
          defaults={{ date, time: times.startTime }}
          onDone={() => onAdded(t('meetings:scheduled'))}
        />
      ) : (
        <EventForm
          defaultDate={date}
          defaultTimes={times}
          onDone={onClose}
          onSaved={() => onAdded(t('event.added'))}
        />
      )}
    </Modal>
  );
}
