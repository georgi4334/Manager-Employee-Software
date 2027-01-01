import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useDeleteCategory } from '../api/delete-category';
import { useDeleteSkill } from '../api/delete-skill';
import { useSkillErrors } from '../hooks/use-skill-errors';

export interface DeleteItem {
  kind: 'skill' | 'category';
  id: string;
  name: string;
}

/** Asks before a skill nobody has, or an empty category, is deleted for good. */
export function DeleteDialog({
  open,
  item,
  onClose,
  onDeleted,
}: {
  open: boolean;
  /** It stays while the dialog closes. */
  item?: DeleteItem;
  onClose: () => void;
  onDeleted: (name: string) => void;
}) {
  const { t } = useTranslation('skills');
  const errors = useSkillErrors();
  const skill = useDeleteSkill();
  const category = useDeleteCategory();
  const remove = item?.kind === 'category' ? category : skill;
  const close = () => {
    remove.reset();
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={close}
      title={t('catalog.deleteTitle', { name: item?.name ?? '' })}
      busy={remove.isPending}
    >
      <p className="text-sm">
        {t(item?.kind === 'category' ? 'catalog.deleteCategoryText' : 'catalog.deleteSkillText')}
      </p>
      {remove.isError && <Alert tone="danger">{errors.apiError(remove.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={remove.isPending} onClick={close}>
          {t('catalog.cancel')}
        </Button>
        <Button
          variant="danger"
          // still on screen while the dialog closes: it must not send twice
          disabled={remove.isPending || !open}
          onClick={() => {
            if (item) remove.mutate(item.id, { onSuccess: () => onDeleted(item.name) });
          }}
        >
          {t('catalog.delete')}
        </Button>
      </div>
    </Modal>
  );
}
