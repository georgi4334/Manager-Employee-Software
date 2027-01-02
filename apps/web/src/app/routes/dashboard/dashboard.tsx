import { gridMoveTarget, type DashboardWidget, type GrantedPermissions } from '@intime/contracts';
import { Settings2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SkeletonCard, SkeletonGroup, SkeletonStatCard } from '@/components/ui/skeleton';
import { useDashboardLayout } from '@/features/dashboard/api/get-dashboard-layout';
import { useResetLayout } from '@/features/dashboard/api/reset-layout';
import { useSaveLayout } from '@/features/dashboard/api/save-layout';
import { AddTile } from '@/features/dashboard/components/add-tile';
import { EditBar } from '@/features/dashboard/components/edit-bar';
import { WidgetToolbar } from '@/features/dashboard/components/edit-toolbar';
import { GRID_CLASS, SPAN_CLASS, useGridColumns } from '@/features/dashboard/components/grid';
import { UndoToast } from '@/features/dashboard/components/undo-toast';
import { useDashboardDraft } from '@/features/dashboard/hooks/use-dashboard-draft';
import { useDashboardDrag } from '@/features/dashboard/hooks/use-dashboard-drag';
import { useMessages } from '@/hooks/use-messages';
import { useCurrentUser } from '@/lib/auth';
import { DashboardTile } from './dashboard-tile';
import { WidgetPicker } from './widget-picker';
import { canUse, WIDGETS } from './widgets/widgets';

/** The workspace dashboard (docs/adr/0034-dashboard.md): an administrator arranges it for everybody. */
export default function DashboardPage() {
  const { t } = useTranslation('dashboard');
  const messages = useMessages();
  const { data: user } = useCurrentUser();
  const saved = useDashboardLayout();
  const save = useSaveLayout();
  const reset = useResetLayout();
  const columns = useGridColumns();
  const [picking, setPicking] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const layout = useDashboardDraft({ frame, saved: saved.data, columns });
  const { draft, editing, ids, spans, missing, removed } = layout;
  const { dragging, press, cardOf } = useDashboardDrag({ frame, list, layout, columns });
  const granted = user?.permissions as GrantedPermissions | undefined;
  const features = user?.workspace;

  // While arranging every widget is placed (moves follow what is on screen); otherwise only the usable ones.
  const shown = editing ? ids : ids.filter((id) => canUse(WIDGETS[id], granted, features));
  const title = (id: DashboardWidget) => t(`widgets.${id}.title`);
  const failed = save.error ?? reset.error;

  const finish = (run: Promise<unknown>) => void run.then(layout.stop, () => undefined);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('intro')}</p>
        </div>
        {saved.data?.canEdit && !editing && (
          <Button variant="secondary" onClick={layout.start}>
            <Settings2 className="size-4" aria-hidden="true" />
            {t('customize')}
          </Button>
        )}
      </div>

      {draft && (
        <EditBar
          saving={save.isPending}
          resetting={reset.isPending}
          onAdd={() => setPicking(true)}
          onReset={() => finish(reset.mutateAsync())}
          onCancel={layout.stop}
          onSave={() => finish(save.mutateAsync(draft))}
        />
      )}
      {failed && <Alert tone="danger">{messages.apiError(failed)}</Alert>}

      {saved.isPending && (
        <SkeletonGroup label={t('loading')} className={GRID_CLASS}>
          {Array.from({ length: 3 }, (_, i) => (
            <SkeletonStatCard key={i} />
          ))}
          <SkeletonCard className={SPAN_CLASS[2]} />
          <SkeletonCard />
        </SkeletonGroup>
      )}
      {saved.isError && <Alert tone="danger">{messages.apiError(saved.error)}</Alert>}

      {saved.data && shown.length === 0 && (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {t('empty')}
        </p>
      )}

      <div ref={frame} className="relative">
        <ul ref={list} className={GRID_CLASS} aria-label={t('title')}>
          {shown.map((id, index) => (
            <DashboardTile
              key={id}
              id={id}
              span={layout.spanOf(id)}
              columns={columns}
              granted={granted}
              features={features}
              editing={editing}
              dragging={dragging === id}
              toolbar={
                editing && (
                  <WidgetToolbar
                    id={id}
                    name={title(id)}
                    icon={WIDGETS[id].icon}
                    span={layout.spanOf(id)}
                    position={index}
                    canMove={(direction) =>
                      gridMoveTarget(spans, index, direction, columns) !== null
                    }
                    onMove={(direction) => layout.move(index, direction)}
                    onResize={(option) => layout.resize(index, option)}
                    onRemove={() => layout.removeAt(index)}
                    onPress={(event) => {
                      // what is being saved is not changed any more
                      if (!save.isPending && !reset.isPending) press(event, id, cardOf(id));
                    }}
                  />
                )
              }
            />
          ))}
          {editing && missing.length > 0 && (
            <AddTile available={missing.length} onAdd={() => setPicking(true)} />
          )}
        </ul>
      </div>
      <WidgetPicker
        open={picking}
        onClose={() => setPicking(false)}
        missing={missing}
        granted={granted}
        features={features}
        onAdd={(id) => {
          setPicking(false);
          layout.add(id);
        }}
      />

      {editing && (
        <p aria-live="polite" className="sr-only">
          {layout.announcement}
        </p>
      )}
      <UndoToast
        name={removed ? title(removed.id) : null}
        stamp={removed?.stamp ?? 0}
        onUndo={layout.undoRemove}
        onDismiss={layout.forgetRemoved}
      />
    </div>
  );
}
