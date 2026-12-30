import { FEEDBACK_BOXES, type FeedbackBox } from '@intime/contracts';
import { MessageSquarePlus, MessageSquareText } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useChart } from '@/api/organization/get-chart';
import { useVisibleSections } from '@/app/navigation/sections';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { TabList } from '@/components/ui/tabs';
import { BottomToast } from '@/components/ui/toast';
import { paths } from '@/config/paths';
import { PAGE_SIZE, useFeedback } from '@/features/feedback/api/get-feedback';
import { FeedbackCard } from '@/features/feedback/components/feedback-card';
import { GiveForm } from '@/features/feedback/components/give-form';
import { RemoveDialog } from '@/features/feedback/components/remove-dialog';
import { useFeedbackErrors } from '@/features/feedback/hooks/use-feedback-errors';
import { useSectionPage } from '@/hooks/use-section-page';
import { useCurrentUser } from '@/lib/auth';
import { usePermission } from '@/lib/authorization';

export default function FeedbackPage() {
  const { t } = useTranslation('feedback');
  const errors = useFeedbackErrors();
  const [params, setParams] = useSearchParams();
  const canGive = usePermission('feedback.give');
  const me = useCurrentUser();
  // Managers (reports) and HR (all) can also read what was shared with a person's manager.
  const receivedScope = me.data?.permissions['feedback.view_received'];
  const canReadOthers = receivedScope === 'reports' || receivedScope === 'all';
  const chart = useChart();
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; stamp: number } | null>(null);
  const say = (text: string) => setToast({ text, stamp: Date.now() });
  const [employeeId, setEmployeeId] = useState('');

  const boxes: FeedbackBox[] = useVisibleSections(paths.feedback.path);
  const requested = FEEDBACK_BOXES.find((b) => b === params.get('box'));
  const box: FeedbackBox =
    requested && boxes.includes(requested) ? requested : (boxes[0] ?? 'received');

  const [page, setPage] = useSectionPage(box);
  const query = useFeedback({ box, employeeId, page }, boxes.length > 0);
  const data = query.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        {canGive && (
          <Button aria-haspopup="dialog" onClick={() => setCreating(true)}>
            <MessageSquarePlus className="size-4" aria-hidden="true" />
            {t('new')}
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{t('intro')}</p>
      <Modal open={creating} onClose={() => setCreating(false)} title={t('form.title')}>
        <GiveForm
          onSent={() => {
            setCreating(false);
            say(t('sent'));
          }}
        />
      </Modal>
      <RemoveDialog
        id={removing}
        onClose={() => setRemoving(null)}
        onRemoved={() => {
          setRemoving(null);
          say(t('removed'));
        }}
      />
      <BottomToast
        message={toast?.text ?? null}
        stamp={toast?.stamp ?? 0}
        dismissLabel={t('dismiss')}
        onDismiss={() => setToast(null)}
      />

      {boxes.length > 1 && (
        <TabList
          mode="toggle"
          label={t('tabs.label')}
          tabs={boxes.map((name) => ({ name, label: t(`tabs.${name}`) }))}
          value={box}
          onChange={(name) => {
            const next = new URLSearchParams(params);
            next.set('box', name);
            setParams(next, { replace: true });
          }}
        />
      )}

      {box === 'received' && canReadOthers && (
        <Select
          aria-label={t('whose')}
          value={employeeId}
          onChange={(ev) => {
            setEmployeeId(ev.target.value);
            setPage(1);
          }}
        >
          <option value="">{t('mine')}</option>
          {(chart.data?.nodes ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {t('sharedWith', { name: `${p.firstName} ${p.lastName}` })}
            </option>
          ))}
        </Select>
      )}

      {query.isPending && boxes.length > 0 && (
        <SkeletonGroup label={t('loading')} className="space-y-4">
          {[0, 1, 2].map((n) => (
            <div key={n} className="space-y-3 rounded-xl glass p-4">
              <div className="flex items-center gap-3">
                <Skeleton className="size-11 shrink-0 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/5" />
                  <Skeleton className="h-3.5 w-1/4" />
                </div>
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-4 w-4/5" />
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
            <MessageSquareText className="size-8 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">{t(`empty.${box}`)}</p>
          </Card>
        ) : (
          <>
            <ul className="space-y-4" aria-label={t(`tabs.${box}`)}>
              {data.items.map((item) => (
                <FeedbackCard
                  key={item.id}
                  item={item}
                  box={box}
                  onRemove={() => setRemoving(item.id)}
                />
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
