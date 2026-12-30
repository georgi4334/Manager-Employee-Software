import { Check } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useDecideRequest } from '@/features/leave/api/decide-request';
import { useDecideTimesheet } from '@/features/time/api/decide-timesheet';
import { useMessages } from '@/hooks/use-messages';
import { usePresence } from '@/hooks/use-presence';
import type { Selectable } from './kinds';

/**
 * Runs the same single decisions one after another for the selected leave requests and weeks. Always rendered: it
 * rises in with the first selection and sinks out when nothing is selected (`motion-dock`), keeping the last count
 * on screen while it leaves.
 */
export function BulkBar({
  items,
  onClear,
  onDone,
}: {
  items: Selectable[];
  onClear: () => void;
  onDone: (text: string, failed: string[]) => void;
}) {
  const { t } = useTranslation('inbox');
  const messages = useMessages();
  const approveLeave = useDecideRequest('approve');
  const rejectLeave = useDecideRequest('reject');
  const decideSheet = useDecideTimesheet();
  const [confirming, setConfirming] = useState(false);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<{ count: number; error: unknown } | null>(null);
  const open = items.length > 0;
  const presence = usePresence(open);
  const [lastCount, setLastCount] = useState(items.length);
  const [wasOpen, setWasOpen] = useState(open);
  if (open && items.length !== lastCount) setLastCount(items.length);
  if (open !== wasOpen) {
    setWasOpen(open);
    // a new selection starts fresh; while leaving, the bar keeps what it showed
    if (open) {
      setConfirming(false);
      setFailure(null);
    }
  }
  const count = open ? items.length : lastCount;

  const run = async (action: 'approve' | 'reject') => {
    setRunning(true);
    setFailure(null);
    let ok = 0;
    const failed: string[] = [];
    let first: unknown = null;
    for (const item of items) {
      try {
        if (item.kind === 'leave')
          await (action === 'approve' ? approveLeave : rejectLeave).mutateAsync({
            request: item.request,
          });
        else await decideSheet.mutateAsync({ id: item.sheet.id, action });
        ok += 1;
      } catch (error) {
        failed.push(item.key);
        first ??= error;
      }
    }
    setRunning(false);
    setConfirming(false);
    if (failed.length > 0) setFailure({ count: failed.length, error: first });
    onDone(t(action === 'approve' ? 'bulk.approved' : 'bulk.rejected', { count: ok }), failed);
  };

  if (!presence.mounted) return null;
  return (
    <div
      role="region"
      aria-label={t('bulk.label')}
      data-state={presence.state}
      // leaving: still visible for a moment, but nothing in it can be used
      inert={!open}
      className="motion-dock fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mx-auto max-w-2xl space-y-2 rounded-2xl border border-dock-border bg-dock p-3 text-dock-foreground shadow-[var(--dock-shadow)] md:bottom-6 md:left-[calc(var(--sidebar-w,16rem)+1.5rem)] md:right-6"
    >
      {failure && (
        <Alert tone="danger">
          {t('bulk.failed', { count: failure.count })} {messages.apiError(failure.error)}
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto px-1 font-semibold">
          {/* the number rises in again whenever it changes */}
          <span key={count} className="motion-enter inline-block">
            {t('bulk.selected', { count })}
          </span>
        </span>
        {confirming ? (
          <>
            <span className="text-sm">{t('bulk.confirmReject', { count })}</span>
            <Button variant="danger" disabled={running} onClick={() => void run('reject')}>
              {t('bulk.confirm')}
            </Button>
            <Button
              variant="ghost"
              className="text-dock-foreground"
              onClick={() => setConfirming(false)}
            >
              {t('bulk.cancel')}
            </Button>
          </>
        ) : (
          <>
            <Button disabled={running} onClick={() => void run('approve')}>
              <Check className="size-4" aria-hidden="true" />
              {t('bulk.approve', { count })}
            </Button>
            <Button variant="secondary" disabled={running} onClick={() => setConfirming(true)}>
              {t('bulk.reject', { count })}
            </Button>
            <Button variant="ghost" className="text-dock-foreground" onClick={onClear}>
              {t('bulk.clear')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
