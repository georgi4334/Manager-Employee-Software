import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { BottomToast } from '@/components/ui/toast';
import { useItemDialog } from '@/hooks/use-item-dialog';
import { useTemplates } from '../api/get-templates';
import { useChecklistErrors } from '../hooks/use-checklist-errors';
import { Loading, Empty } from './list-states';
import { TemplateCard } from './template-card';
import { TemplateForm } from './template-form';

// ----- Templates ---------------------------------------------------------------------------------

export function TemplatesTab() {
  const { t } = useTranslation('checklists');
  const errors = useChecklistErrors();
  const query = useTemplates();
  const creating = useItemDialog();
  const [toast, setToast] = useState<{ text: string; stamp: number } | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button className="w-full sm:w-auto" aria-haspopup="dialog" onClick={() => creating.show()}>
          <Plus className="size-4" aria-hidden="true" />
          {t('templates.new')}
        </Button>
      </div>
      <Modal open={creating.open} onClose={creating.close} title={t('editor.newTitle')}>
        <TemplateForm
          key={creating.stamp}
          onCancel={creating.close}
          onSaved={(name) => {
            creating.close();
            setToast({ text: t('templates.created', { name }), stamp: Date.now() });
          }}
        />
      </Modal>
      <BottomToast
        message={toast?.text ?? null}
        stamp={toast?.stamp ?? 0}
        dismissLabel={t('dismiss')}
        onDismiss={() => setToast(null)}
      />
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <Alert tone="danger">{errors.apiError(query.error)}</Alert>
      ) : query.data.items.length === 0 ? (
        <Empty text={t('templates.empty')} />
      ) : (
        <ul aria-label={t('tabs.templates')} className="grid gap-3 sm:grid-cols-2">
          {query.data.items.map((tpl) => (
            <TemplateCard key={tpl.id} template={tpl} />
          ))}
        </ul>
      )}
    </div>
  );
}
