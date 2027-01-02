import {
  CALENDAR_LINK_PARTS,
  type CalendarLinkKind,
  type CalendarLinkPart,
} from '@intime/contracts';
import { Info } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useDialogBusy } from '@/components/ui/modal';
import { SwitchField } from '@/components/ui/switch-field';
import { usePermission } from '@/lib/authorization';
import { useCalendarErrors } from '../hooks/use-calendar-errors';

/** What the other calendar gets, one switch each, and where that goes. Used to connect and to change. */
export function LinkParts({
  kind,
  parts,
  action,
  sending,
  error,
  onCancel,
  onSubmit,
}: {
  kind: CalendarLinkKind;
  /** What is switched on at first. */
  parts: readonly CalendarLinkPart[];
  /** The button that sends it. */
  action: string;
  sending: boolean;
  error: unknown;
  onCancel: () => void;
  onSubmit: (parts: CalendarLinkPart[]) => void;
}) {
  const { t } = useTranslation('calendar');
  const errors = useCalendarErrors();
  const id = useId();
  useDialogBusy(sending);
  const [chosen, setChosen] = useState<ReadonlySet<CalendarLinkPart>>(new Set(parts));
  const [missing, setMissing] = useState(false);
  const canSeeLeave = usePermission('leave.view');
  const canMeet = usePermission('one_on_one.manage');
  const offered = CALENDAR_LINK_PARTS.filter(
    (part) => (part !== 'leave' || canSeeLeave) && (part !== 'meetings' || canMeet),
  );
  const hints: Partial<Record<CalendarLinkPart, string>> = {
    leave: t('connect.parts.leaveHint'),
    meetings: t('connect.parts.meetingsHint'),
  };

  const toggle = (part: CalendarLinkPart) => {
    setMissing(false);
    setChosen((current) => {
      const next = new Set(current);
      if (!next.delete(part)) next.add(part);
      return next;
    });
  };

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const picked = offered.filter((part) => chosen.has(part));
        if (picked.length === 0) setMissing(true);
        else onSubmit(picked);
      }}
    >
      <fieldset aria-describedby={missing ? `${id}-missing` : undefined}>
        <legend className="text-sm text-muted-foreground">{t('connect.parts.label')}</legend>
        <div className="divide-y divide-border">
          {offered.map((part) => (
            <SwitchField
              key={part}
              label={t(`connect.parts.${part}`)}
              hint={hints[part]}
              checked={chosen.has(part)}
              disabled={sending}
              onChange={() => toggle(part)}
            />
          ))}
        </div>
      </fieldset>
      {missing && (
        <p id={`${id}-missing`} role="alert" className="text-sm text-danger">
          {t('connect.parts.required')}
        </p>
      )}
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0">{t(`connect.copies.${kind}`)}</span>
      </p>
      {error !== null && <Alert tone="danger">{errors.apiError(error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={sending} onClick={onCancel}>
          {t('connect.cancel')}
        </Button>
        <Button type="submit" disabled={sending}>
          {action}
        </Button>
      </div>
    </form>
  );
}
