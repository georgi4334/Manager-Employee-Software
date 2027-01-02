import { addDays, WORK_PLACES, type TeamWeek } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useDialogBusy } from '@/components/ui/modal';
import { Segment, Segments } from '@/components/ui/segments';
import { formatDay } from '@/utils/format';
import { useSetUsualWeek } from '../api/set-usual-week';
import { useAttendanceErrors } from '../hooks/use-attendance-errors';

/** Any Monday: only the names of the days are shown. */
const MONDAY = '2024-01-01';

/** Where I usually work, one line per day. Weekend days only when I work then. The content of a dialog. */
export function UsualWeekForm({
  me,
  onDone,
}: {
  me: NonNullable<TeamWeek['me']>;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation('attendance');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useAttendanceErrors();
  const save = useSetUsualWeek();
  const [places, setPlaces] = useState(me.usual);
  useDialogBusy(save.isPending);
  const shown = places.map((_, i) => i).filter((i) => i < 5 || me.works[i] || me.usual[i]);

  return (
    <form
      aria-label={t('week.usualTitle')}
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ places }, { onSuccess: onDone });
      }}
    >
      {shown.map((i) => (
        <Segments key={i} legend={formatDay(addDays(MONDAY, i), language, { weekday: 'long' })}>
          {[...WORK_PLACES, null].map((place) => (
            <Segment
              key={place ?? 'unset'}
              name={`usual-${i}`}
              value={place ?? 'unset'}
              checked={places[i] === place}
              disabled={save.isPending}
              onChange={() => setPlaces(places.map((p, at) => (at === i ? place : p)))}
            >
              {place ? (
                t(`week.state.${place}`)
              ) : (
                <>
                  <span aria-hidden="true">–</span>
                  <span className="sr-only">{t('week.state.unset')}</span>
                </>
              )}
            </Segment>
          ))}
        </Segments>
      ))}
      {save.isError && <Alert tone="danger">{errors.apiError(save.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={save.isPending} onClick={onDone}>
          {t('week.cancel')}
        </Button>
        <Button type="submit" disabled={save.isPending || save.isSuccess}>
          {t(save.isPending ? 'week.saving' : 'week.save')}
        </Button>
      </div>
    </form>
  );
}
