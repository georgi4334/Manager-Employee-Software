import { useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { QuickPick } from '@/components/ui/quick-pick';
import { SwitchField } from '@/components/ui/switch-field';
import { useMessages } from '@/hooks/use-messages';
import { cn } from '@/utils/cn';
import type { EventTimes } from '../hooks/use-event-times';
import type { EventFormValues } from '../utils/forms';
import { useLengthText } from '../utils/length';
import { minutesOf } from '../utils/time-grid';

/** One tap sets how long the event lasts, in minutes. */
const LENGTHS = [15, 30, 60, 90, 120];

/** When the event is: all day or from–to, with one-tap lengths while it stays on one day. */
export function EventWhenFields({
  form,
  times,
}: {
  form: UseFormReturn<EventFormValues>;
  times: EventTimes;
}) {
  const { t } = useTranslation('calendar');
  const messages = useMessages();
  const lengthText = useLengthText();
  const [allDay, startDate, endDate, startTime, endTime] = useWatch({
    control: form.control,
    name: ['allDay', 'startDate', 'endDate', 'startTime', 'endTime'],
  });
  const fieldErrors = form.formState.errors;
  const showEndDate =
    allDay || times.otherDay || endDate !== startDate || Boolean(fieldErrors.endDate);
  const length =
    startTime && endTime && startDate === endDate ? minutesOf(endTime) - minutesOf(startTime) : 0;

  return (
    <div className="space-y-3 border-t border-border pt-3">
      <SwitchField
        label={t('form.allDay')}
        {...form.register('allDay', { onChange: times.onAllDay })}
      />
      <div className={cn('grid grid-cols-2 gap-3', !allDay && !showEndDate && 'sm:grid-cols-3')}>
        <div className={cn(!showEndDate && 'col-span-2 sm:col-span-1')}>
          <Field label={t('form.startDate')} error={messages.validation(fieldErrors.startDate)}>
            {(field) => (
              <Input
                {...field}
                type="date"
                {...form.register('startDate', { onChange: times.onStartDate })}
              />
            )}
          </Field>
        </div>
        {showEndDate && (
          <Field label={t('form.endDate')} error={messages.validation(fieldErrors.endDate)}>
            {(field) => <Input {...field} type="date" {...form.register('endDate')} />}
          </Field>
        )}
        {!allDay && (
          <>
            <Field label={t('form.startTime')} error={messages.validation(fieldErrors.startTime)}>
              {(field) => (
                <Input
                  {...field}
                  type="time"
                  {...form.register('startTime', { onChange: times.onStartTime })}
                />
              )}
            </Field>
            <Field label={t('form.endTime')} error={messages.validation(fieldErrors.endTime)}>
              {(field) => (
                <Input
                  {...field}
                  type="time"
                  {...form.register('endTime', { onChange: times.onEndTime })}
                />
              )}
            </Field>
          </>
        )}
      </div>
      {!allDay && !showEndDate && (
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label={t('form.length')} className="flex flex-wrap gap-2">
            {LENGTHS.map((minutes) => (
              <QuickPick
                key={minutes}
                picked={length === minutes}
                disabled={!startTime}
                onClick={() => times.setLength(minutes)}
              >
                {lengthText({ hours: Math.floor(minutes / 60), minutes: minutes % 60 })}
              </QuickPick>
            ))}
          </div>
          <Button
            type="button"
            variant="ghost"
            className="px-0 underline-offset-4 hover:bg-transparent hover:underline"
            onClick={times.openOtherDay}
          >
            {t('form.otherDay')}
          </Button>
        </div>
      )}
    </div>
  );
}
