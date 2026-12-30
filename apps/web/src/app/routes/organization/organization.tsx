import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useVisibleSections } from '@/app/navigation/sections';
import { TabList, TabPanel } from '@/components/ui/tabs';
import { paths } from '@/config/paths';
import { ChartTab } from '@/features/organization/components/chart-tab';
import { DepartmentsTab } from '@/features/organization/components/departments-tab';
import { TeamsTab } from '@/features/organization/components/teams-tab';
import { cn } from '@/utils/cn';

type Tab = 'chart' | 'departments' | 'teams';

export default function OrganizationPage() {
  const { t } = useTranslation('organization');
  const [params, setParams] = useSearchParams();
  const TABS: Tab[] = useVisibleSections(paths.organization.path);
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
