import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useVisibleSections } from '@/app/navigation/sections';
import { TabList, TabPanel } from '@/components/ui/tabs';
import { paths } from '@/config/paths';
import { ApprovalsTab } from '@/features/time/components/approvals-tab';
import { ReportsTab } from '@/features/time/components/reports-tab';
import { WeekTab } from '@/features/time/components/week-tab';
import { useToday } from '@/hooks/use-today';

type Tab = 'week' | 'approvals' | 'reports';

export default function TimePage() {
  const { t } = useTranslation('time');
  const [params, setParams] = useSearchParams();
  const tabs: Tab[] = useVisibleSections(paths.time.path);
  const requested = params.get('tab');
  const tab: Tab | undefined = tabs.find((candidate) => candidate === requested) ?? tabs[0];
  const today = useToday();

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      {tabs.length > 1 && (
        <TabList
          label={t('tabs.label')}
          idPrefix="time"
          tabs={tabs.map((name) => ({ name, label: t(`tabs.${name}`) }))}
          value={tab ?? ''}
          onChange={(name) => setParams(name === tabs[0] ? {} : { tab: name }, { replace: true })}
        />
      )}
      <TabPanel value={tab ?? ''} idPrefix="time">
        {tab === 'week' && <WeekTab today={today} />}
        {tab === 'approvals' && <ApprovalsTab />}
        {tab === 'reports' && <ReportsTab today={today} />}
      </TabPanel>
    </div>
  );
}
