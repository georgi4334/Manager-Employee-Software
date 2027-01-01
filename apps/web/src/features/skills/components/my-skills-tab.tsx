import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOwnEmployee } from '@/api/employees/get-own-employee';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { SearchField } from '@/components/ui/search-field';
import { useSkillErrors } from '../hooks/use-skill-errors';
import { useSkillLevels } from '../hooks/use-skill-levels';
import { searchGroups, skillSummary } from '../utils/my-skills';
import { MySkillsLoading, NoSkills } from './list-states';
import { SavedMessage } from './saved-message';
import { SkillList } from './skill-list';
import { SkillsSummary } from './skills-summary';

export function MySkillsTab() {
  const { t } = useTranslation('skills');
  const own = useOwnEmployee();
  if (own.data) return <MySkills employeeId={own.data.id} />;
  return own.isPending ? <MySkillsLoading /> : <NoSkills text={t('noEmployee')} />;
}

function MySkills({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation('skills');
  const errors = useSkillErrors();
  const { groups, canEdit, error, retry, change, failed, saved } = useSkillLevels(employeeId);
  const [query, setQuery] = useState('');

  if (!groups) {
    if (!error) return <MySkillsLoading />;
    return (
      <Card className="space-y-3 text-center">
        <Alert tone="danger">{errors.apiError(error)}</Alert>
        <Button onClick={retry}>{t('retry')}</Button>
      </Card>
    );
  }
  if (groups.length === 0) {
    return <NoSkills text={canEdit ? t('emptyCatalog') : t('noRatings')} />;
  }

  const shown = searchGroups(groups, query);
  return (
    <div className="space-y-4">
      <SavedMessage saved={saved} groups={groups} />
      <SkillsSummary summary={skillSummary(groups)} />
      <SearchField label={t('mine.search')} value={query} onChange={setQuery} />
      {shown.length === 0 ? (
        <NoSkills text={t('mine.noMatch')} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {shown.map((group) => (
            <Card key={group.id} role="region" aria-labelledby={`skills-${group.id}`}>
              <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-border pb-3">
                <CardTitle id={`skills-${group.id}`} className="min-w-0 break-words">
                  {group.name}
                </CardTitle>
                {group.count > 0 && (
                  <p className="shrink-0 text-sm text-muted-foreground">
                    {t('mine.count', { count: group.count })}
                  </p>
                )}
              </div>
              <SkillList
                group={group}
                labelledBy={`skills-${group.id}`}
                canEdit={canEdit}
                failed={failed}
                onChange={change}
              />
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
