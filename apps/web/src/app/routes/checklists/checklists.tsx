import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useVisibleSections } from '@/app/navigation/sections';
import { TabList, TabContent } from '@/components/ui/tabs';
import { paths } from '@/config/paths';
import { MineTab } from '@/features/checklists/components/mine-tab';
import { PeopleTab } from '@/features/checklists/components/people-tab';
import { TemplatesTab } from '@/features/checklists/components/templates-tab';

type Tab = 'mine' | 'people' | 'templates';

/** Onboarding and offboarding checklists (docs/adr/0040-onboarding-checklists.md). */
export default function ChecklistsPage() {
  const { t } = useTranslation('checklists');
  const [params, setParams] = useSearchParams();
  const tabs: Tab[] = useVisibleSections(paths.checklists.list.path);
  const tab: Tab = tabs.find((x) => x === params.get('tab')) ?? tabs[0] ?? 'mine';

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('intro')}</p>
      </div>
      {tabs.length > 1 && (
        <TabList
          mode="toggle"
          label={t('tabs.label')}
          tabs={tabs.map((name) => ({ name, label: t(`tabs.${name}`) }))}
          value={tab}
          onChange={(name) => {
            const next = new URLSearchParams(params);
            if (name === tabs[0]) next.delete('tab');
            else next.set('tab', name);
            setParams(next, { replace: true });
          }}
        />
      )}
      <TabContent value={tab}>
        {tab === 'mine' && <MineTab />}
        {tab === 'people' && <PeopleTab />}
        {tab === 'templates' && <TemplatesTab />}
      </TabContent>
    </div>
  );
}
