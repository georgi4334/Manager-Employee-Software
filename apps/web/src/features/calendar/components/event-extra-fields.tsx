import { EVENT_REMINDER_CHOICES, type CalendarScope, type SeriesMode } from '@intime/contracts';
import { AlignLeft, Bell, MapPin, Repeat } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { ExtraFields } from '@/hooks/use-extra-fields';
import { useMessages } from '@/hooks/use-messages';
import type { EventExtra } from '../utils/extras';
import type { EventFormValues } from '../utils/forms';
import { RepeatFields } from './repeat-fields';

const EXTRAS = [
  ['repeat', Repeat],
  ['reminder', Bell],
  ['location', MapPin],
  ['description', AlignLeft],
] as const;

/** The optional fields that are open, and a button for each of the others. */
export function EventExtraFields({
  form,
  scope,
  mode,
  extras,
}: {
  form: UseFormReturn<EventFormValues>;
  scope: CalendarScope;
  mode: SeriesMode;
  extras: ExtraFields<EventExtra>;
}) {
  const { t } = useTranslation('calendar');
  const messages = useMessages();
  const fieldErrors = form.formState.errors;
  const { open, asked } = extras;
  const offered = EXTRAS.filter(
    ([extra]) =>
      !open.has(extra) &&
      !(extra === 'repeat' && mode === 'this') &&
      !(extra === 'reminder' && scope === 'company'),
  );

  return (
    <>
      {open.has('repeat') && mode !== 'this' && (
        <RepeatFields form={form} autoFocus={asked === 'repeat'} />
      )}
      {open.has('reminder') && scope !== 'company' && (
        <Field label={t('reminder.label')} hint={t('reminder.hint')}>
          {(field) => (
            <Select {...field} autoFocus={asked === 'reminder'} {...form.register('reminder')}>
              <option value="">{t('reminder.none')}</option>
              {EVENT_REMINDER_CHOICES.map((minutes) => (
                <option key={minutes} value={String(minutes)}>
                  {t(`reminder.choice.${minutes}`)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      {open.has('location') && (
        <Field label={t('form.location')} error={messages.validation(fieldErrors.location)}>
          {(field) => (
            <Input
              {...field}
              maxLength={200}
              autoComplete="off"
              autoFocus={asked === 'location'}
              {...form.register('location')}
            />
          )}
        </Field>
      )}
      {open.has('description') && (
        <Field label={t('form.description')} error={messages.validation(fieldErrors.description)}>
          {(field) => (
            <Textarea
              {...field}
              maxLength={1000}
              autoFocus={asked === 'description'}
              {...form.register('description')}
            />
          )}
        </Field>
      )}
      {offered.length > 0 && (
        <div
          role="group"
          aria-label={t('form.more.label')}
          className="flex flex-wrap gap-2 border-t border-border pt-4"
        >
          {offered.map(([extra, Icon]) => (
            <Button key={extra} type="button" variant="secondary" onClick={() => extras.ask(extra)}>
              <Icon className="size-4" aria-hidden="true" />
              {t(`form.more.${extra}`)}
            </Button>
          ))}
        </div>
      )}
    </>
  );
}
