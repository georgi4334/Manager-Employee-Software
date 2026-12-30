import type { ChecklistTemplate } from '@intime/contracts';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { BackLink } from '@/components/ui/back-link';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { SkeletonCard, SkeletonGroup } from '@/components/ui/skeleton';
import { paths } from '@/config/paths';
import { useDeleteTemplate } from '@/features/checklists/api/delete-template';
import { useTemplate } from '@/features/checklists/api/get-template';
import { TemplateForm } from '@/features/checklists/components/template-form';
import { useChecklistErrors } from '@/features/checklists/hooks/use-checklist-errors';
import { isApiError } from '@/lib/api-error';

const BACK = paths.checklists.list.getHref({ tab: 'templates' });

/** Change a template (`/checklists/templates/:id`); a new one is written in a dialog on the Templates tab. */
export default function TemplateEditorPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation('checklists');
  const errors = useChecklistErrors();
  const query = useTemplate(id);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <BackLink to={BACK}>{t('editor.back')}</BackLink>
      {query.isPending ? (
        <SkeletonGroup label={t('loading')}>
          <SkeletonCard rows={5} />
        </SkeletonGroup>
      ) : query.isSuccess ? (
        <Editor key={id} template={query.data} />
      ) : isApiError(query.error, 'NOT_FOUND') ? (
        <h1 className="text-2xl font-semibold">{t('editor.notFound')}</h1>
      ) : (
        <Alert tone="danger">{errors.apiError(query.error)}</Alert>
      )}
    </div>
  );
}

function Editor({ template }: { template: ChecklistTemplate }) {
  const { t } = useTranslation('checklists');
  const navigate = useNavigate();
  const errors = useChecklistErrors();
  const remove = useDeleteTemplate();
  const [asking, setAsking] = useState(false);
  const back = () => void navigate(BACK);
  const keep = () => {
    remove.reset();
    setAsking(false);
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t('editor.editTitle')}</h1>
        <Button aria-haspopup="dialog" onClick={() => setAsking(true)}>
          <Trash2 className="size-4" aria-hidden="true" />
          {t('editor.delete')}
        </Button>
      </div>
      <Card>
        <TemplateForm template={template} onSaved={back} />
      </Card>
      <Modal
        open={asking}
        onClose={keep}
        title={t('editor.deleteTitle')}
        subtitle={template.name}
        busy={remove.isPending}
      >
        <p className="text-sm">{t('editor.confirmDelete')}</p>
        {remove.isError && <Alert tone="danger">{errors.apiError(remove.error)}</Alert>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={remove.isPending} onClick={keep}>
            {t('cancel')}
          </Button>
          <Button
            variant="danger"
            disabled={remove.isPending || remove.isSuccess}
            onClick={() => remove.mutate(template.id, { onSuccess: back })}
          >
            {t('editor.yesDelete')}
          </Button>
        </div>
      </Modal>
    </>
  );
}
