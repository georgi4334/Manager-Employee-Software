import type { Skill } from '@intime/contracts';
import { Archive, ArchiveRestore } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';

/** A skill of the catalog: the row opens it, the button at its end archives it or brings it back. */
export function CatalogRow({
  skill,
  pending,
  onEdit,
  onArchive,
}: {
  skill: Skill;
  pending: boolean;
  onEdit: () => void;
  onArchive: () => void;
}) {
  const { t } = useTranslation('skills');
  const { name, description, archived } = skill;
  const Icon = archived ? ArchiveRestore : Archive;
  const label = t(archived ? 'catalog.restoreSkill' : 'catalog.archiveSkill', { name });
  return (
    <li className="relative flex items-center gap-2 rounded-lg pl-2 hover:bg-surface-muted">
      <div className="min-w-0 flex-1 py-2">
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={t('catalog.edit', { name })}
          onClick={onEdit}
          className={cn(
            'block max-w-full break-words text-left text-sm font-medium after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-ring',
            archived && 'text-muted-foreground',
          )}
        >
          {name}
        </button>
        {description && <p className="break-words text-xs text-muted-foreground">{description}</p>}
      </div>
      <Button
        variant="ghost"
        size="icon"
        // above the row, which is one button itself
        className="relative shrink-0 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        data-move={archived ? 'restore' : 'archive'}
        aria-label={label}
        title={label}
        disabled={pending}
        onClick={onArchive}
      >
        <Icon className="size-4" aria-hidden="true" />
      </Button>
    </li>
  );
}
