import { addDays } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { useFreeTimes } from '@/api/calendar/find-time';
import { useOwnEmployee } from '@/api/employees/get-own-employee';
import { Alert } from '@/components/ui/alert';
import { FreeSlots } from '@/components/ui/free-slots';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { useMessages } from '@/hooks/use-messages';

const DAYS = 7;

/** Times when both people of a 1:1 are free, looked up as soon as it opens. */
export function FreeTimes({
  otherId,
  from,
  minutes,
  repeats,
  onPick,
}: {
  otherId: string;
  /** The first day to look at. */
  from: string;
  minutes: number;
  /** A series is checked for its first meeting only. */
  repeats: boolean;
  onPick: (slot: { date: string; startTime: string }) => void;
}) {
  const { t } = useTranslation(['meetings', 'calendar']);
  const messages = useMessages();
  const own = useOwnEmployee();
  const free = useFreeTimes(
    own.data
      ? {
          employeeIds: [own.data.id, otherId],
          from,
          to: addDays(from, DAYS - 1),
          durationMinutes: minutes,
        }
      : null,
  );
  const error = own.error ?? free.error;

  return (
    <section
      className="space-y-3 border-y border-border py-4"
      aria-label={t('calendar:findTime.title')}
    >
      <p className="text-sm">
        {t('meetings:freeTimes.hint', { count: DAYS })}
        {repeats && ` ${t('meetings:freeTimes.firstOnly')}`}
      </p>
      {error ? (
        <Alert tone="danger">{messages.apiError(error)}</Alert>
      ) : free.data ? (
        <FreeSlots slots={free.data.slots} onPick={onPick} />
      ) : (
        <SkeletonGroup label={t('calendar:findTime.searching')} className="flex flex-wrap gap-2">
          {[0, 1, 2].map((n) => (
            <Skeleton key={n} className="h-11 w-40 rounded-md" />
          ))}
        </SkeletonGroup>
      )}
    </section>
  );
}
