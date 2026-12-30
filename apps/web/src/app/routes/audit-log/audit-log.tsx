import { History, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SkeletonGroup, SkeletonLines } from '@/components/ui/skeleton';
import { useAuditLog } from '@/features/audit/api/get-audit-log';
import { Entries } from '@/features/audit/components/entries';
import { useFilters } from '@/features/audit/hooks/use-filters';
import { useMessages } from '@/hooks/use-messages';

/** The audit log (docs/adr/0041-audit-log-viewer.md): read-only, newest first, grouped by workspace day. */
export default function AuditLogPage() {
  const { t } = useTranslation('audit');
  const messages = useMessages();
  const { filters, set } = useFilters();
  const validRange = !filters.from || !filters.to || filters.from <= filters.to;
  const query = useAuditLog(filters, validRange);
  const data = query.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const filtered = Boolean(
    filters.area || filters.from || filters.to || filters.entityId || filters.actorUserId,
  );
  const actorName =
    filters.actorUserId &&
    data?.items.find((i) => i.actor.userId === filters.actorUserId)?.actor.name;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('intro')}</p>
      </div>

      <section aria-label={t('filters')} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t('area')}>
            {(field) => (
              <Select
                {...field}
                value={filters.area ?? ''}
                onChange={(e) => set({ area: e.target.value || undefined })}
              >
                <option value="">{t('allAreas')}</option>
                {(data?.areas ?? []).map((area) => (
                  <option key={area} value={area}>
                    {t(`areas.${area}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t('from')}>
            {(field) => (
              <Input
                {...field}
                type="date"
                value={filters.from ?? ''}
                onChange={(e) => set({ from: e.target.value || undefined })}
              />
            )}
          </Field>
          <Field label={t('to')} error={validRange ? undefined : t('invalidRange')}>
            {(field) => (
              <Input
                {...field}
                type="date"
                value={filters.to ?? ''}
                invalid={!validRange}
                onChange={(e) => set({ to: e.target.value || undefined })}
              />
            )}
          </Field>
        </div>
        {(filters.entityId || filters.actorUserId || filtered) && (
          <div className="flex flex-wrap items-center gap-2">
            {filters.entityId && (
              <span className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface px-3 text-sm">
                <History className="size-4" aria-hidden="true" />
                {t('recordFilter')}
              </span>
            )}
            {filters.actorUserId && (
              <span className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface px-3 text-sm">
                <UserRound className="size-4" aria-hidden="true" />
                {t('actorFilter', { name: actorName || t('unknownPerson') })}
              </span>
            )}
            {filtered && (
              <Button
                variant="ghost"
                onClick={() =>
                  set({
                    area: undefined,
                    from: undefined,
                    to: undefined,
                    entity: undefined,
                    actor: undefined,
                  })
                }
              >
                {t('clearFilters')}
              </Button>
            )}
          </div>
        )}
      </section>

      {query.isPending && validRange && (
        <SkeletonGroup label={t('loading')} className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Card key={i}>
              <SkeletonLines lines={2} />
            </Card>
          ))}
        </SkeletonGroup>
      )}
      {query.isError && (
        <Card className="space-y-3 text-center">
          <Alert tone="danger">{messages.apiError(query.error)}</Alert>
          <Button onClick={() => void query.refetch()}>{t('retry')}</Button>
        </Card>
      )}
      {data && validRange && (
        <>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {t('total', { count: data.total })}
          </p>
          {data.items.length === 0 ? (
            <Card>
              <p className="text-center text-sm text-muted-foreground">{t('empty')}</p>
            </Card>
          ) : (
            <Entries items={data.items} onFilter={(changes) => set(changes)} />
          )}
          {pages > 1 && (
            <nav className="flex items-center justify-between gap-2" aria-label={t('pagination')}>
              <Button
                variant="secondary"
                disabled={filters.page <= 1}
                onClick={() => set({ page: String(filters.page - 1) }, true)}
              >
                {t('previous')}
              </Button>
              <span className="text-sm text-muted-foreground">
                {t('page', { page: filters.page, pages })}
              </span>
              <Button
                variant="secondary"
                disabled={filters.page >= pages}
                onClick={() => set({ page: String(filters.page + 1) }, true)}
              >
                {t('next')}
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
