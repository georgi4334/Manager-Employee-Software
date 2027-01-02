import { Plus, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useVisibleSections } from '@/app/navigation/sections';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { TabList } from '@/components/ui/tabs';
import { BottomToast } from '@/components/ui/toast';
import { paths } from '@/config/paths';
import { KindsTab } from '@/features/requests/components/kinds-tab';
import { RequestForm } from '@/features/requests/components/request-form';
import { RequestsTab } from '@/features/requests/components/requests-tab';
import { usePermission } from '@/lib/authorization';

/** Ask for equipment, access or a certificate (docs/adr/0055-simple-requests.md). `?new=1` opens the form. */
export default function RequestsPage() {
  const { t } = useTranslation('requests');
  const [params, setParams] = useSearchParams();
  const canCreate = usePermission('request.create');
  const [toast, setToast] = useState<{ text: string; stamp: number; failed?: boolean } | null>(
    null,
  );
  const say = (text: string) => setToast({ text, stamp: Date.now() });
  const sayFailed = (text: string) => setToast({ text, stamp: Date.now(), failed: true });
  const tabs = useVisibleSections(paths.requests.path);
  const tab = tabs.find((name) => name === params.get('tab')) ?? 'mine';
  const creating = canCreate && params.get('new') === '1';
  const change = (edit: (next: URLSearchParams) => void) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        edit(next);
        return next;
      },
      { replace: true },
    );
  const closeForm = () => change((next) => next.delete('new'));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        {canCreate && (
          <Button aria-haspopup="dialog" onClick={() => change((next) => next.set('new', '1'))}>
            <Plus className="size-4" aria-hidden="true" />
            {t('new')}
          </Button>
        )}
      </div>
      <Modal open={creating} onClose={closeForm} title={t('new')}>
        <RequestForm
          onCancel={closeForm}
          onSent={() => {
            change((next) => {
              next.delete('new');
              next.delete('tab');
            });
            say(t('said.sent'));
          }}
        />
      </Modal>
      <BottomToast
        message={toast?.text ?? null}
        stamp={toast?.stamp ?? 0}
        icon={toast?.failed ? <TriangleAlert className="size-5" /> : undefined}
        dismissLabel={t('dismiss')}
        onDismiss={() => setToast(null)}
      />
      <TabList
        mode="toggle"
        label={t('tabs.label')}
        tabs={tabs.map((name) => ({ name, label: t(`tabs.${name}`) }))}
        value={tab}
        onChange={(name) => change((next) => next.set('tab', name))}
      />
      {tab === 'kinds' ? (
        <KindsTab onSaid={say} />
      ) : (
        <RequestsTab box={tab} onSaid={say} onFailed={sayFailed} />
      )}
    </div>
  );
}
