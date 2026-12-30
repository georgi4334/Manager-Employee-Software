import { CalendarPlus, MessagesSquare } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { useVisibleSections } from '@/app/navigation/sections';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { TabList } from '@/components/ui/tabs';
import { paths } from '@/config/paths';
import { useMeetingPeople } from '@/features/one-on-ones/api/get-meeting-people';
import { PAGE_SIZE, useMeetings } from '@/features/one-on-ones/api/get-meetings';
import { MeetingCard } from '@/features/one-on-ones/components/meeting-card';
import { ScheduleForm } from '@/features/one-on-ones/components/schedule-form';
import { useMeetingErrors } from '@/features/one-on-ones/hooks/use-meeting-errors';
import { useSectionPage } from '@/hooks/use-section-page';

export default function MeetingsPage() {
  const { t } = useTranslation('meetings');
  const errors = useMeetingErrors();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const tabs = useVisibleSections(paths.oneOnOnes.list.path);
  const tab = tabs.find((s) => s === params.get('status')) ?? 'upcoming';
  const [page, setPage] = useSectionPage(tab);
  const people = useMeetingPeople();
  const query = useMeetings({ status: tab, page });
  const data = query.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const canSchedule = (people.data?.items.length ?? 0) > 0;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        {canSchedule && (
          <Button aria-haspopup="dialog" onClick={() => setCreating(true)}>
            <CalendarPlus className="size-4" aria-hidden="true" />
            {t('new')}
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{t('intro')}</p>
      {people.isSuccess && !canSchedule && (
        <Card>
          <p className="text-sm text-muted-foreground">{t('nobody')}</p>
        </Card>
      )}
      <Modal open={creating} onClose={() => setCreating(false)} title={t('form.title')}>
        <ScheduleForm
          people={people.data?.items ?? []}
          onDone={(id) => {
            setCreating(false);
            void navigate(paths.oneOnOnes.detail.getHref(id));
          }}
        />
      </Modal>

      <TabList
        mode="toggle"
        label={t('tabs.label')}
        tabs={tabs.map((name) => ({ name, label: t(`tabs.${name}`) }))}
        value={tab}
        onChange={(name) => {
          const next = new URLSearchParams(params);
          if (name === 'upcoming') next.delete('status');
          else next.set('status', name);
          setParams(next, { replace: true });
        }}
      />

      {query.isPending && (
        <SkeletonGroup label={t('loading')} className="space-y-4">
          {[0, 1, 2].map((n) => (
            <div key={n} className="space-y-3 rounded-xl glass p-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-14 w-12 shrink-0 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/5" />
                  <Skeleton className="h-3.5 w-3/5" />
                </div>
              </div>
              <Skeleton className="h-3.5 w-1/2" />
            </div>
          ))}
        </SkeletonGroup>
      )}
      {query.isError && (
        <Card className="space-y-3 text-center">
          <Alert tone="danger">{errors.apiError(query.error)}</Alert>
          <Button onClick={() => void query.refetch()}>{t('retry')}</Button>
        </Card>
      )}
      {data &&
        (data.items.length === 0 ? (
          <Card className="flex flex-col items-center gap-2 py-8 text-center">
            <MessagesSquare className="size-8 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">{t('empty')}</p>
          </Card>
        ) : (
          <>
            <ul className="space-y-4" aria-label={t('title')}>
              {data.items.map((m) => (
                <MeetingCard key={m.id} meeting={m} />
              ))}
            </ul>
            {pages > 1 && (
              <nav className="flex items-center justify-between gap-2" aria-label={t('pagination')}>
                <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  {t('previous')}
                </Button>
                <span className="text-sm text-muted-foreground">{t('page', { page, pages })}</span>
                <Button
                  variant="secondary"
                  disabled={page >= pages}
                  onClick={() => setPage(page + 1)}
                >
                  {t('next')}
                </Button>
              </nav>
            )}
          </>
        ))}
    </div>
  );
}
