import type { RequestBox } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useSectionPage } from '@/hooks/use-section-page';
import { PAGE_SIZE, useRequests } from '../api/get-requests';
import { DecideDialog, type Deciding } from './decide-dialog';
import { LoadFailed, NoRequests, RequestsLoading } from './list-states';
import { RequestCard } from './request-card';

/** My requests, newest first, or those to take care of, oldest first. */
export function RequestsTab({
  box,
  onSaid,
  onFailed,
}: {
  box: RequestBox;
  onSaid: (text: string) => void;
  onFailed: (text: string) => void;
}) {
  const { t } = useTranslation('requests');
  const [page, setPage] = useSectionPage(box);
  const [deciding, setDeciding] = useState<Deciding | null>(null);
  const [open, setOpen] = useState(false);
  const { data, isPending, error, refetch } = useRequests({ box, page });
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  // The last one of the last page was settled.
  if (page > pages && data) setPage(pages);

  if (isPending) return <RequestsLoading />;
  if (error) return <LoadFailed error={error} onRetry={() => void refetch()} />;
  return (
    <>
      <DecideDialog
        open={open}
        deciding={deciding}
        onClose={() => setOpen(false)}
        onDecided={(text) => {
          setOpen(false);
          onSaid(text);
        }}
      />
      {data.items.length === 0 ? (
        <NoRequests text={t(`empty.${box}`)} />
      ) : (
        <ul className="space-y-3" aria-label={t(`tabs.${box}`)}>
          {data.items.map((item) => (
            <RequestCard
              key={item.id}
              item={item}
              box={box}
              onSaid={onSaid}
              onFailed={onFailed}
              onDecide={(decision) => {
                setDeciding({ request: item, decision });
                setOpen(true);
              }}
            />
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav className="flex items-center justify-between gap-2" aria-label={t('pagination')}>
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            {t('previous')}
          </Button>
          <span className="text-sm text-muted-foreground">{t('page', { page, pages })}</span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            {t('next')}
          </Button>
        </nav>
      )}
    </>
  );
}
