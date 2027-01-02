import type { TeamWeek } from '@intime/contracts';
import { CalendarCog, Pencil } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { formatDay } from '@/utils/format';
import { PlaceChoice } from './place-choice';
import { PlacePill } from './place-pill';
import { UsualWeekForm } from './usual-week-form';

type Me = NonNullable<TeamWeek['me']>;

/** My own days: a tap on one opens the choice of a place; the usual week is a dialog of its own. */
export function MyWeek({ me }: { me: Me }) {
  const { t, i18n } = useTranslation('attendance');
  const language = i18n.resolvedLanguage ?? 'en';
  // The dialogs keep what they show while they close.
  const [day, setDay] = useState<Me['days'][number] | null>(null);
  const [open, setOpen] = useState<'day' | 'usual' | null>(null);
  const close = () => setOpen(null);
  const long = (date: string) =>
    formatDay(date, language, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <section aria-labelledby="my-week" className="space-y-3 rounded-xl glass p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 id="my-week" className="font-semibold">
            {t('week.mine')}
          </h3>
          <p className="text-sm text-muted-foreground">{t('week.who')}</p>
        </div>
        {me.canPlan && (
          <Button variant="secondary" onClick={() => setOpen('usual')}>
            <CalendarCog className="size-4" aria-hidden="true" />
            {t('week.usualButton')}
          </Button>
        )}
      </div>
      <ul
        aria-label={t('week.mine')}
        className="divide-y divide-border sm:grid sm:auto-cols-fr sm:grid-flow-col sm:gap-2 sm:divide-y-0"
      >
        {me.days.map((item) => {
          const content = (
            <>
              <span className="text-sm">
                <span className="font-medium">
                  {formatDay(item.date, language, { weekday: 'short' })}
                </span>{' '}
                <span className="tabular-nums text-muted-foreground">
                  {formatDay(item.date, language, { day: 'numeric', month: 'short' })}
                </span>
              </span>
              <PlacePill state={item.state} half={item.half} />
            </>
          );
          const shape =
            'flex min-h-12 w-full items-center justify-between gap-2 sm:min-h-20 sm:flex-col sm:justify-center sm:rounded-xl sm:border sm:border-border sm:p-2';
          return (
            <li key={item.date} className="min-w-0">
              {me.canPlan && item.state !== 'away' ? (
                <button
                  type="button"
                  aria-label={t('week.change', {
                    day: long(item.date),
                    state: [
                      t(`week.state.${item.state}`),
                      ...(item.half ? [t('week.half')] : []),
                    ].join(', '),
                  })}
                  className={`${shape} rounded-lg text-left hover:bg-accent/50`}
                  onClick={() => {
                    setDay(item);
                    setOpen('day');
                  }}
                >
                  {content}
                  <Pencil
                    className="size-3.5 text-muted-foreground max-sm:hidden"
                    aria-hidden="true"
                  />
                </button>
              ) : (
                <div className={shape}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
      <Modal open={open === 'day'} onClose={close} title={day ? long(day.date) : ''}>
        {day && <PlaceChoice key={day.date} day={day} usual={me.usual} onDone={close} />}
      </Modal>
      <Modal
        open={open === 'usual'}
        onClose={close}
        title={t('week.usualTitle')}
        subtitle={t('week.usualHint')}
      >
        <UsualWeekForm me={me} onDone={close} />
      </Modal>
    </section>
  );
}
