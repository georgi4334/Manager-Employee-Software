import { scheduleIndex, WORK_PLACES, type TeamWeek, type WorkPlace } from '@intime/contracts';
import { Check, Undo2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { useDialogBusy } from '@/components/ui/modal';
import { cn } from '@/utils/cn';
import { useSetPlannedDay } from '../api/set-planned-day';
import { useAttendanceErrors } from '../hooks/use-attendance-errors';
import { MODE_ICON } from './record-row';

type Me = NonNullable<TeamWeek['me']>;

/** The place of one day: one tap saves and closes. The content of a dialog. */
export function PlaceChoice({
  day,
  usual,
  onDone,
}: {
  day: Me['days'][number];
  usual: Me['usual'];
  onDone: () => void;
}) {
  const { t } = useTranslation('attendance');
  const errors = useAttendanceErrors();
  const save = useSetPlannedDay();
  const resting = save.isPending || save.isSuccess;
  useDialogBusy(save.isPending);
  const asUsual = usual[scheduleIndex(day.date)] ?? 'unset';
  const choose = (place: WorkPlace | null) =>
    save.mutate({ date: day.date, place }, { onSuccess: onDone });

  return (
    <div className="space-y-2">
      {WORK_PLACES.map((place) => {
        const Icon = MODE_ICON[place];
        const picked = day.state === place;
        return (
          <button
            key={place}
            type="button"
            aria-pressed={picked}
            disabled={resting}
            onClick={() => (picked ? onDone() : choose(place))}
            className={cn('menu-item min-h-12 w-full', picked && 'font-semibold text-primary')}
          >
            <Icon className="size-5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 text-left">{t(`week.state.${place}`)}</span>
            {picked && <Check className="size-4 shrink-0" aria-hidden="true" />}
          </button>
        );
      })}
      {day.changed && (
        <button
          type="button"
          disabled={resting}
          onClick={() => choose(null)}
          className="menu-item min-h-12 w-full"
        >
          <Undo2 className="size-5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-left">
            {t('week.asUsual', { state: t(`week.state.${asUsual}`) })}
          </span>
        </button>
      )}
      {save.isError && <Alert tone="danger">{errors.apiError(save.error)}</Alert>}
    </div>
  );
}
