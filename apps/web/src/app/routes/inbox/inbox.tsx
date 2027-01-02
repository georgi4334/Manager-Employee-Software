import { Inbox, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useInbox, countByKind, INBOX_KINDS } from '@/app/inbox/use-inbox';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { SkeletonGroup, SkeletonCard } from '@/components/ui/skeleton';
import { TabList } from '@/components/ui/tabs';
import { BottomToast } from '@/components/ui/toast';
import { DecideDialog, type Deciding } from '@/features/requests/components/decide-dialog';
import { useMessages } from '@/hooks/use-messages';
import { BulkBar } from './bulk-bar';
import { Group } from './group';
import { type Filter, type Selectable, isBulk } from './kinds';
import { Row } from './row';

/** "Waiting for me" (docs/adr/0038-waiting-for-me.md): everything that needs the user's decision, in one place. */
export default function InboxPage() {
  const { t } = useTranslation(['inbox', 'requests']);
  const messages = useMessages();
  const inbox = useInbox();
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [said, setSaid] = useState('');
  const [failed, setFailed] = useState<{ text: string; stamp: number } | null>(null);
  const [deciding, setDeciding] = useState<Deciding | null>(null);
  const [declining, setDeclining] = useState(false);
  const counts = countByKind(inbox.items);
  const shown = inbox.items.filter((i) => filter === 'all' || i.kind === filter);
  // Only what is on screen is decided: a selection hidden by the filter stays put but is not acted on.
  const selectable = shown.filter(
    (i): i is Selectable => (i.kind === 'leave' || i.kind === 'timesheet') && selected.has(i.key),
  );

  const toggle = (key: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  /** Ticks every shown row of a kind, or clears them when all are ticked already. */
  const toggleAll = (keys: string[]) =>
    setSelected((current) => {
      const next = new Set(current);
      const all = keys.every((key) => next.has(key));
      for (const key of keys) {
        if (all) next.delete(key);
        else next.add(key);
      }
      return next;
    });

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-28">
      <div>
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('intro')}</p>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {said}
      </p>

      <TabList
        mode="toggle"
        label={t('filter.label')}
        tabs={(['all', ...INBOX_KINDS] as const).map((name) => ({
          name,
          label: t('filter.option', {
            name: t(`filter.${name}`),
            count: name === 'all' ? inbox.items.length : counts[name],
          }),
        }))}
        value={filter}
        onChange={(name) => setFilter(name as Filter)}
      />

      {inbox.error && (
        <Alert tone="danger">
          {messages.apiError(inbox.error)}{' '}
          <button type="button" className="font-semibold underline" onClick={inbox.refetch}>
            {t('retry')}
          </button>
        </Alert>
      )}

      {inbox.isPending && inbox.items.length === 0 ? (
        <SkeletonGroup label={t('loading')} className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
        </SkeletonGroup>
      ) : shown.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 py-10 text-center">
          <Inbox className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="font-medium">{filter === 'all' ? t('empty') : t('emptyFilter')}</p>
        </Card>
      ) : (
        INBOX_KINDS.filter((kind) => shown.some((i) => i.kind === kind)).map((kind) => {
          const keys = shown.filter((i) => i.kind === kind).map((i) => i.key);
          const ticked = keys.filter((key) => selected.has(key)).length;
          return (
            <Group
              key={kind}
              kind={kind}
              count={counts[kind]}
              selectAll={
                isBulk(kind)
                  ? { ticked, total: keys.length, onToggle: () => toggleAll(keys) }
                  : undefined
              }
            >
              {shown
                .filter((i) => i.kind === kind)
                .map((item) => (
                  <Row
                    key={item.key}
                    item={item}
                    selected={selected.has(item.key)}
                    onToggle={() => toggle(item.key)}
                    onFailed={(text) => setFailed({ text, stamp: Date.now() })}
                    onDecline={(request) => {
                      setDeciding({ request, decision: 'declined' });
                      setDeclining(true);
                    }}
                    onDone={(text) => {
                      setSaid(text);
                      setSelected((s) => {
                        const next = new Set(s);
                        next.delete(item.key);
                        return next;
                      });
                    }}
                  />
                ))}
            </Group>
          );
        })
      )}

      <DecideDialog
        open={declining}
        deciding={deciding}
        onClose={() => setDeclining(false)}
        onDecided={(text) => {
          setDeclining(false);
          setSaid(text);
        }}
      />
      <BottomToast
        message={failed?.text ?? null}
        stamp={failed?.stamp ?? 0}
        icon={<TriangleAlert className="size-5" />}
        dismissLabel={t('requests:dismiss')}
        onDismiss={() => setFailed(null)}
      />
      <BulkBar
        items={selectable}
        onClear={() => setSelected(new Set())}
        onDone={(text, failed) => {
          setSaid(text);
          // what failed stays selected, so the bar stays with the error and a retry is one click away
          setSelected(new Set(failed));
        }}
      />
    </div>
  );
}
