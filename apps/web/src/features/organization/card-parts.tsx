import { Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmployeeAvatar } from '@/features/employees/EmployeeAvatar';
import { Button } from '@/shared/ui/button';

/** Who leads a department or a team: initials and a sentence, or that nobody does. */
export function LeaderLine({
  person,
  text,
}: {
  person: { firstName: string; lastName: string } | null;
  text: string;
}) {
  return (
    <span className="flex min-h-7 min-w-0 items-center gap-2 text-sm">
      {person && (
        <EmployeeAvatar
          firstName={person.firstName}
          lastName={person.lastName}
          className="size-7 text-xs"
        />
      )}
      <span className={person ? 'min-w-0 break-words' : 'text-muted-foreground'}>{text}</span>
    </span>
  );
}

/** Edit and delete of a department or team; both open a dialog that the tab owns. Left out = not allowed. */
export function CardActions({
  name,
  onEdit,
  onDelete,
}: {
  name: string;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation('organization');
  if (!onEdit && !onDelete) return null;
  return (
    <div className="flex shrink-0 flex-wrap justify-end gap-2">
      {onEdit && (
        <Button variant="secondary" aria-haspopup="dialog" onClick={onEdit}>
          <Pencil className="size-4" aria-hidden="true" />
          {t('actions.edit')} <span className="sr-only">{name}</span>
        </Button>
      )}
      {onDelete && (
        <Button aria-haspopup="dialog" onClick={onDelete}>
          <Trash2 className="size-4" aria-hidden="true" />
          {t('actions.delete')} <span className="sr-only">{name}</span>
        </Button>
      )}
    </div>
  );
}
