import type { Skill } from '@intime/contracts';
import { ChevronDown, Pencil, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { cn } from '@/utils/cn';
import { splitArchived, type CatalogCategory } from '../utils/catalog';
import { CatalogRow } from './catalog-row';

/** A category with its skills; the archived ones are put away at the end. The tab owns the dialogs. */
export function CategoryCard({
  category,
  pending,
  error,
  onAdd,
  onEdit,
  onEditSkill,
  onArchive,
}: {
  category: CatalogCategory;
  /** Skills that are being archived or brought back. */
  pending: readonly string[];
  error?: string;
  onAdd: () => void;
  onEdit: () => void;
  onEditSkill: (skill: Skill) => void;
  onArchive: (skill: Skill, archived: boolean) => void;
}) {
  const { t } = useTranslation('skills');
  const { id, name, skills } = category;
  const { active, archived } = splitArchived(skills);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // A row that leaves takes the keyboard focus with it: on to the row in its place, or to "Add".
  const left = useRef<{ move: string; index: number } | null>(null);
  useEffect(() => {
    if (!left.current || document.activeElement !== document.body) return;
    const { move, index } = left.current;
    left.current = null;
    const rows = root.current?.querySelectorAll<HTMLElement>(`[data-move="${move}"]`) ?? [];
    const next = rows[Math.min(index, rows.length - 1)];
    (next ?? root.current?.querySelector<HTMLElement>('[data-add]'))?.focus();
  }, [skills]);

  const rows = (list: readonly Skill[]) =>
    list.map((skill, index) => (
      <CatalogRow
        key={skill.id}
        skill={skill}
        pending={pending.includes(skill.id)}
        onEdit={() => onEditSkill(skill)}
        onArchive={() => {
          left.current = { move: skill.archived ? 'restore' : 'archive', index };
          onArchive(skill, !skill.archived);
        }}
      />
    ));

  return (
    <Card
      ref={root}
      role="region"
      aria-labelledby={`category-${id}`}
      className="flex flex-col gap-3 md:p-5"
    >
      <div className="-mt-2 flex items-center gap-3 border-b border-border pb-1">
        <CardTitle id={`category-${id}`} className="min-w-0 flex-1 break-words">
          {name}
        </CardTitle>
        <p className="shrink-0 text-sm text-muted-foreground">
          {active.length === 0 ? t('people.none') : t('mine.count', { count: active.length })}
        </p>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-1 shrink-0 text-muted-foreground"
          aria-haspopup="dialog"
          aria-label={t('catalog.editCategory', { name })}
          title={t('catalog.editCategory', { name })}
          onClick={onEdit}
        >
          <Pencil className="size-4" aria-hidden="true" />
        </Button>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      {active.length > 0 && (
        <ul aria-labelledby={`category-${id}`} className="-mx-2">
          {rows(active)}
        </ul>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3">
        <button
          type="button"
          data-add=""
          aria-haspopup="dialog"
          aria-label={t('addTo', { category: name })}
          onClick={onAdd}
          className="group flex min-h-11 items-center rounded-full"
        >
          <span className="flex items-center gap-1.5 rounded-full border border-dashed border-primary py-1 pl-2.5 pr-3 text-sm font-medium transition-colors group-hover:bg-accent group-hover:text-accent-foreground">
            <Plus className="size-4 shrink-0 text-primary" aria-hidden="true" />
            {t('catalog.addHere')}
          </span>
        </button>
        {archived.length > 0 && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:bg-surface-muted"
          >
            {t('catalog.archivedList', { number: archived.length })}
            <ChevronDown
              className={cn('size-4 transition-transform', open && 'rotate-180')}
              aria-hidden="true"
            />
          </button>
        )}
      </div>
      {open && archived.length > 0 && (
        <div className="space-y-1 border-t border-border pt-3">
          <p className="text-xs text-muted-foreground">{t('catalog.archivedHint')}</p>
          <ul aria-label={t('catalog.archivedIn', { name })} className="-mx-2">
            {rows(archived)}
          </ul>
        </div>
      )}
    </Card>
  );
}
