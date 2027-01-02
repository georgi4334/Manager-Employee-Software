import type { CalendarLinkKind } from '@intime/contracts';
import { Check, Copy, TriangleAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

/** The new address, this one time, and where it goes in the other calendar. */
export function LinkAddress({
  kind,
  address,
  onDone,
}: {
  kind: CalendarLinkKind;
  address: string;
  onDone: () => void;
}) {
  const { t } = useTranslation('calendar');
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied('yes');
    } catch {
      // Not allowed, or not there at all: the address is selected, ready to be copied by hand.
      input.current?.select();
      setCopied('no');
    }
  };

  return (
    <div className="space-y-4">
      <Field label={t('connect.address.label')} hint={t('connect.address.once')}>
        {(field) => (
          <div className="flex gap-2">
            <Input
              {...field}
              ref={input}
              readOnly
              value={address}
              onFocus={(event) => event.target.select()}
            />
            <Button onClick={() => void copy()}>
              {copied === 'yes' ? (
                <Check className="size-4" aria-hidden="true" />
              ) : (
                <Copy className="size-4" aria-hidden="true" />
              )}
              {t('connect.address.copy')}
            </Button>
          </div>
        )}
      </Field>
      <p role="status" className="text-sm empty:hidden">
        {copied === 'yes' && t('connect.address.copied')}
        {copied === 'no' && t('connect.address.copyFailed')}
      </p>
      <ol className="list-decimal space-y-1 pl-5 text-sm marker:text-muted-foreground">
        <li>{t(`connect.steps.${kind}.first`)}</li>
        <li>{t(`connect.steps.${kind}.second`)}</li>
        <li>{t(`connect.steps.${kind}.third`)}</li>
      </ol>
      <p className="flex items-start gap-2 text-sm font-medium">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
        <span className="min-w-0">{t('connect.address.warning')}</span>
      </p>
      <p className="text-sm text-muted-foreground">{t('connect.address.delay')}</p>
      <div className="flex justify-end">
        <Button variant="secondary" onClick={onDone}>
          {t('connect.address.done')}
        </Button>
      </div>
    </div>
  );
}
