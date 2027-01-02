import type { RequestKind } from '@intime/contracts';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useRequestKinds } from '../api/get-request-kinds';
import { KindForm } from './kind-form';
import { KindRow } from './kind-row';
import { LoadFailed, RequestsLoading } from './list-states';

/** What people can ask for, and who takes care of it. */
export function KindsTab({ onSaid }: { onSaid: (text: string) => void }) {
  const { t } = useTranslation('requests');
  const { data, isPending, error, refetch } = useRequestKinds();
  const [open, setOpen] = useState(false);
  /** The kind in the dialog; undefined = a new one. It stays while the dialog closes. */
  const [edited, setEdited] = useState<RequestKind | undefined>();
  const show = (kind?: RequestKind) => {
    setEdited(kind);
    setOpen(true);
  };

  if (isPending) return <RequestsLoading />;
  if (error) return <LoadFailed error={error} onRetry={() => void refetch()} />;
  return (
    <>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t(edited ? 'kinds.editTitle' : 'kinds.add')}
      >
        <KindForm
          kind={edited}
          onCancel={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            onSaid(t('said.saved'));
          }}
        />
      </Modal>
      <ul aria-label={t('tabs.kinds')} className="divide-y divide-border rounded-xl glass">
        {data.items.map((kind) => (
          <KindRow key={kind.id} kind={kind} onEdit={() => show(kind)} onSaid={onSaid} />
        ))}
      </ul>
      <div className="flex justify-end">
        <Button variant="secondary" aria-haspopup="dialog" onClick={() => show()}>
          <Plus className="size-4" aria-hidden="true" />
          {t('kinds.add')}
        </Button>
      </div>
    </>
  );
}
