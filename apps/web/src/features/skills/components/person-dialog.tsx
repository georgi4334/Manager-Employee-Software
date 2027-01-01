import type { PersonSkills } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { SkeletonGroup, SkeletonLines } from '@/components/ui/skeleton';
import { useSkillErrors } from '../hooks/use-skill-errors';
import { useSkillLevels } from '../hooks/use-skill-levels';
import { skillSummary } from '../utils/my-skills';
import { SavedMessage } from './saved-message';
import { SkillList } from './skill-list';

/** All skills of a person. Who may change them is the server's answer; everybody else only looks. */
export function PersonDialog({
  person,
  open,
  onClose,
}: {
  person: PersonSkills;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation('skills');
  const errors = useSkillErrors();
  const { id, firstName, lastName } = person.employee;
  const { groups, canEdit, saving, error, retry, change, failed, saved } = useSkillLevels(id);
  const name = `${firstName} ${lastName}`;
  const count = groups ? skillSummary(groups).count : person.ratings.length;
  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={saving}
      title={name}
      subtitle={count === 0 ? t('people.none') : t('mine.count', { count })}
    >
      {groups ? (
        <div
          role="group"
          aria-label={t('skillsOf', { name })}
          // Nothing to press when one may only look, and the keyboard has to reach what it scrolls.
          tabIndex={canEdit ? undefined : 0}
          className="space-y-6 rounded-md"
        >
          <SavedMessage saved={saved} groups={groups} />
          {groups.length === 0 && (
            <p className="text-sm">{canEdit ? t('emptyCatalog') : t('noRatings')}</p>
          )}
          {groups.map((group) => (
            <section key={group.id} aria-labelledby={`person-${group.id}`}>
              <h3
                id={`person-${group.id}`}
                className="mb-3 break-words border-b border-border pb-2 text-sm font-semibold"
              >
                {group.name}
              </h3>
              <SkillList
                group={group}
                labelledBy={`person-${group.id}`}
                canEdit={canEdit}
                failed={failed}
                onChange={change}
              />
            </section>
          ))}
        </div>
      ) : error ? (
        <div className="space-y-3">
          <Alert tone="danger">{errors.apiError(error)}</Alert>
          <Button onClick={retry}>{t('retry')}</Button>
        </div>
      ) : (
        <SkeletonGroup label={t('loading')}>
          <SkeletonLines lines={8} />
        </SkeletonGroup>
      )}
    </Modal>
  );
}
