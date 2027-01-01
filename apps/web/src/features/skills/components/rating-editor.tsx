import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { useSkillErrors } from '../hooks/use-skill-errors';
import { useSkillLevels } from '../hooks/use-skill-levels';
import { SavedMessage } from './saved-message';
import { SkillList } from './skill-list';

/** The levels of somebody else, opened inside their card in People. */
export function RatingEditor({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation('skills');
  const errors = useSkillErrors();
  const { groups, canEdit, error, change, failed, saved } = useSkillLevels(employeeId);

  if (!groups) {
    return error ? (
      <Alert tone="danger">{errors.apiError(error)}</Alert>
    ) : (
      <p role="status" className="text-sm text-muted-foreground">
        {t('loading')}
      </p>
    );
  }
  if (groups.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('emptyCatalog')}</p>;
  }
  return (
    <div className="grid grid-cols-1 gap-x-8 gap-y-6 border-t border-border pt-4 lg:grid-cols-2">
      <SavedMessage saved={saved} groups={groups} />
      {groups.map((group) => (
        <section key={group.id} aria-labelledby={`cat-${employeeId}-${group.id}`}>
          <h3
            id={`cat-${employeeId}-${group.id}`}
            className="mb-3 break-words border-b border-border pb-2 text-sm font-semibold"
          >
            {group.name}
          </h3>
          <SkillList
            group={group}
            labelledBy={`cat-${employeeId}-${group.id}`}
            canEdit={canEdit}
            failed={failed}
            onChange={change}
          />
        </section>
      ))}
    </div>
  );
}
