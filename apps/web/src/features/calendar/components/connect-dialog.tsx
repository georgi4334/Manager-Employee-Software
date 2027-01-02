import type { CalendarLink, CalendarLinkKind } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/modal';
import { DialogStep } from './dialog-step';
import { EditLink } from './edit-link';
import { EndLink } from './end-link';
import { LinkAddress } from './link-address';
import { LinkOverview } from './link-overview';
import { NewLink } from './new-link';

type Step =
  | { name: 'list' }
  | { name: 'new'; kind: CalendarLinkKind }
  | { name: 'address'; kind: CalendarLinkKind; address: string }
  | { name: 'edit'; link: CalendarLink }
  | { name: 'end'; link: CalendarLink };

const LIST: Step = { name: 'list' };

/**
 * "Your calendar elsewhere" (docs/adr/0054-calendar-link.md): the connected calendars, and connecting another one. The
 * address lives in this component only, so whoever shows the dialog unmounts it when it is closed.
 */
export function ConnectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation('calendar');
  const [step, setStep] = useState<Step>(LIST);
  const list = () => setStep({ name: 'list' });

  const title = () => {
    switch (step.name) {
      case 'list':
        return t('connect.title');
      case 'new':
        return t(`connect.new.${step.kind}`);
      case 'address':
        return t(`connect.kinds.${step.kind}`);
      case 'edit':
        return t(`connect.kinds.${step.link.kind}`);
      case 'end':
        return t('connect.end.title', { name: t(`connect.kinds.${step.link.kind}`) });
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title()}>
      {/* The button that led here is gone, so the next step takes the focus; the first one leaves it to the dialog. */}
      <DialogStep key={step.name} label={title()} focus={step !== LIST}>
        {step.name === 'list' && (
          <LinkOverview
            onAdd={(kind) => setStep({ name: 'new', kind })}
            onEdit={(link) => setStep({ name: 'edit', link })}
            onEnd={(link) => setStep({ name: 'end', link })}
          />
        )}
        {step.name === 'new' && (
          <NewLink
            kind={step.kind}
            onCancel={list}
            onCreated={(address) => setStep({ name: 'address', kind: step.kind, address })}
          />
        )}
        {step.name === 'address' && (
          <LinkAddress kind={step.kind} address={step.address} onDone={list} />
        )}
        {step.name === 'edit' && <EditLink link={step.link} onDone={list} />}
        {step.name === 'end' && <EndLink link={step.link} onDone={list} />}
      </DialogStep>
    </Modal>
  );
}
