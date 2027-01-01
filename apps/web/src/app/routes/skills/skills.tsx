import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useVisibleSections } from '@/app/navigation/sections';
import { TabList, TabContent } from '@/components/ui/tabs';
import { paths } from '@/config/paths';
import { useCatalog } from '@/features/skills/api/get-catalog';
import { CatalogTab } from '@/features/skills/components/catalog-tab';
import { MySkillsTab } from '@/features/skills/components/my-skills-tab';
import { PeopleTab } from '@/features/skills/components/people-tab';

type Tab = 'mine' | 'people' | 'catalog';

export default function SkillsPage() {
  const { t } = useTranslation('skills');
  const [params, setParams] = useSearchParams();
  const catalog = useCatalog();
  const canManage = catalog.data?.canManage ?? false;
  // The catalog tab follows the permission (as in the menu); the server's canManage still guards the content.
  const tabs: Tab[] = useVisibleSections(paths.skills.path);
  const requested = tabs.find((x) => x === params.get('tab'));
  const tab: Tab = requested ?? 'mine';

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <p className="text-sm text-muted-foreground">{t('intro')}</p>
      <TabList
        mode="toggle"
        label={t('tabs.label')}
        tabs={tabs.map((name) => ({ name, label: t(`tabs.${name}`) }))}
        value={tab}
        onChange={(name) => {
          const next = new URLSearchParams(params);
          if (name === 'mine') next.delete('tab');
          else next.set('tab', name);
          setParams(next, { replace: true });
        }}
      />
      <TabContent value={tab}>
        {tab === 'mine' && <MySkillsTab />}
        {tab === 'people' && <PeopleTab />}
        {tab === 'catalog' && canManage && <CatalogTab />}
      </TabContent>
    </div>
  );
}
