import type { Skill, SkillCatalog } from '@intime/contracts';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { BottomToast } from '@/components/ui/toast';
import { useItemDialog } from '@/hooks/use-item-dialog';
import { useCatalog } from '../api/get-catalog';
import { useArchive } from '../hooks/use-archive';
import { useSkillErrors } from '../hooks/use-skill-errors';
import { splitArchived, type CatalogCategory } from '../utils/catalog';
import { AddForm } from './add-form';
import { CategoryCard } from './category-card';
import { CategoryForm } from './category-form';
import { DeleteDialog, type DeleteItem } from './delete-dialog';
import { CatalogLoading, NoSkills } from './list-states';
import { SkillForm } from './skill-form';

export function CatalogTab() {
  const { t } = useTranslation('skills');
  const errors = useSkillErrors();
  const catalog = useCatalog();
  if (catalog.data) return <Catalog catalog={catalog.data} />;
  if (catalog.isPending) return <CatalogLoading />;
  return (
    <Card className="space-y-3 text-center">
      <Alert tone="danger">{errors.apiError(catalog.error)}</Alert>
      <Button onClick={() => void catalog.refetch()}>{t('retry')}</Button>
    </Card>
  );
}

function Catalog({ catalog }: { catalog: SkillCatalog }) {
  const { t } = useTranslation('skills');
  const errors = useSkillErrors();
  const { categories } = catalog;
  const adding = useItemDialog<CatalogCategory>();
  const editing = useItemDialog<{ category: CatalogCategory; skill?: Skill }>();
  const deleting = useItemDialog<DeleteItem>();
  const [toast, setToast] = useState<{ text: string; stamp: number; undo?: Skill } | null>(null);
  const say = (text: string, undo?: Skill) => setToast({ text, stamp: Date.now(), undo });
  const { setArchived, pending, failed } = useArchive((skill) =>
    skill.archived
      ? say(t('catalog.archivedNow', { name: skill.name }), skill)
      : say(t('catalog.restored', { name: skill.name })),
  );
  const count = categories.flatMap(({ skills }) => splitArchived(skills).active).length;
  const { category, skill } = editing.item ?? {};
  const askDelete = (item: DeleteItem) => () => {
    editing.close();
    deleting.show(item);
  };
  const onSaved = (name: string) => {
    editing.close();
    say(t('catalog.savedName', { name }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t('mine.count', { count })}</p>
        <Button aria-haspopup="dialog" onClick={() => adding.show()}>
          <Plus className="size-4" aria-hidden="true" />
          {t('catalog.add')}
        </Button>
      </div>
      {categories.length === 0 ? (
        <NoSkills text={t('people.none')} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {categories.map((item) => (
            <CategoryCard
              key={item.id}
              category={item}
              pending={pending}
              error={
                failed && item.skills.some(({ id }) => id === failed.skillId)
                  ? errors.apiError(failed.error)
                  : undefined
              }
              onAdd={() => adding.show(item)}
              onEdit={() => editing.show({ category: item })}
              onEditSkill={(edited) => editing.show({ category: item, skill: edited })}
              onArchive={(moved, archived) => void setArchived(moved, archived)}
            />
          ))}
        </div>
      )}

      <Modal open={adding.open} onClose={adding.close} title={t('catalog.add')}>
        <AddForm
          key={adding.stamp}
          catalog={catalog}
          categoryId={adding.item?.id}
          onCancel={adding.close}
          onAdded={({ category: name, count: added }) => {
            adding.close();
            say(
              added === 0
                ? t('catalog.categoryAdded', { name })
                : t('catalog.added', { count: added, category: name }),
            );
          }}
        />
      </Modal>
      <Modal
        open={editing.open}
        onClose={editing.close}
        title={t(skill ? 'catalog.editSkillTitle' : 'catalog.editCategoryTitle')}
      >
        {category && skill && (
          <SkillForm
            key={editing.stamp}
            skill={skill}
            categoryId={category.id}
            categories={categories}
            onCancel={editing.close}
            onSaved={onSaved}
            onDelete={
              skill.canDelete
                ? askDelete({ kind: 'skill', id: skill.id, name: skill.name })
                : undefined
            }
          />
        )}
        {category && !skill && (
          <CategoryForm
            key={editing.stamp}
            category={category}
            onCancel={editing.close}
            onSaved={onSaved}
            onDelete={
              category.canDelete
                ? askDelete({ kind: 'category', id: category.id, name: category.name })
                : undefined
            }
          />
        )}
      </Modal>
      <DeleteDialog
        open={deleting.open}
        item={deleting.item}
        onClose={deleting.close}
        onDeleted={(name) => {
          deleting.close();
          say(t('catalog.deletedName', { name }));
        }}
      />
      <BottomToast
        message={toast?.text ?? null}
        stamp={toast?.stamp ?? 0}
        dismissLabel={t('catalog.dismiss')}
        action={
          toast?.undo && {
            label: t('catalog.undo'),
            onClick: () => {
              const { undo } = toast;
              setToast(null);
              if (undo) void setArchived(undo, false);
            },
          }
        }
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}
