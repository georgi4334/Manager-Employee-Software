import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { ChartTab } from './ChartTab';
import { DepartmentsTab } from './DepartmentsTab';
import { TeamsTab } from './TeamsTab';
import { cn } from '@/shared/lib/cn';
import { TabList, TabPanel } from '@/shared/ui/tabs';
import { useVisibleSections } from '@/app/sections';

type Tab = 'chart' | 'departments' | 'teams';

export function OrganizationPage() {
  const { t } = useTranslation('organization');
  const [params, setParams] = useSearchParams();
  const TABS: Tab[] = useVisibleSections('/organization');
  const requested = params.get('tab');
  const tab: Tab = TABS.find((candidate) => candidate === requested) ?? 'chart';

  return (
    <div className="space-y-4">
      <div className="mx-auto max-w-4xl space-y-4">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <TabList
          label={t('tabs.label')}
          idPrefix="org"
          tabs={TABS.map((name) => ({ name, label: t(`tabs.${name}`) }))}
          value={tab ?? ''}
          onChange={(name) => setParams(name === 'chart' ? {} : { tab: name }, { replace: true })}
        />
      </div>
      {/* The chart grows sideways, so it gets the room beside the menu; below xl it already fills the width. */}
      <div className={cn('mx-auto', tab === 'chart' ? 'xl:w-[95%]' : 'max-w-4xl')}>
        <TabPanel value={tab ?? ''} idPrefix="org">
          {tab === 'chart' && <ChartTab />}
          {tab === 'departments' && <DepartmentsTab />}
          {tab === 'teams' && <TeamsTab />}
        </TabPanel>
      </div>
    </div>
  );
}
