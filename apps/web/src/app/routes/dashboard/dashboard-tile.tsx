import type { DashboardSpan, DashboardWidget, GrantedPermissions } from '@intime/contracts';
import type { ReactNode } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { useTranslation } from 'react-i18next';
import type { Features } from '@/app/navigation/sections';
import {
  renderedSpan,
  SPAN_CLASS,
  WidgetSpanProvider,
  type GridColumns,
} from '@/features/dashboard/components/grid';
import { cn } from '@/utils/cn';
import { WidgetFailed } from './widget-failed';
import { canUse, WIDGETS } from './widgets/widgets';

/** One widget at its place in the grid. A widget that fails says so itself; the others stay. */
export function DashboardTile({
  id,
  span,
  columns,
  granted,
  features,
  editing,
  dragging,
  toolbar,
}: {
  id: DashboardWidget;
  span: DashboardSpan;
  columns: GridColumns;
  granted: GrantedPermissions | undefined;
  features: Features | undefined;
  editing: boolean;
  dragging: boolean;
  /** Above the widget while the dashboard is arranged. */
  toolbar: ReactNode;
}) {
  const { t } = useTranslation('dashboard');
  const widget = WIDGETS[id];
  const { Component } = widget;
  const title = t(`widgets.${id}.title`);
  return (
    <li
      data-widget={id}
      data-flip={id}
      data-dragging={dragging || undefined}
      className={cn(
        // minmax(0, 1fr): a card's longest unbreakable line must never widen its column
        'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1',
        editing ? 'grid-rows-[auto_1fr]' : 'grid-rows-1',
        SPAN_CLASS[span],
        editing && 'rounded-xl outline-2 outline-offset-2 outline-dashed outline-primary/40',
        // the empty place of the widget that is being dragged
        dragging && 'bg-primary/10 outline-primary [&>*]:invisible',
      )}
    >
      {toolbar}
      {/* While arranging, the widgets are a preview: their links must not navigate away. */}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-1" inert={editing}>
        {canUse(widget, granted, features) ? (
          <WidgetSpanProvider value={renderedSpan(span, columns)}>
            <ErrorBoundary
              fallbackRender={({ resetErrorBoundary }) => (
                <WidgetFailed name={title} onRetry={resetErrorBoundary} />
              )}
            >
              <Component />
            </ErrorBoundary>
          </WidgetSpanProvider>
        ) : (
          <section className="flex min-h-36 flex-col gap-1 rounded-xl glass border-dashed p-4">
            <h2 className="text-base font-semibold">{title}</h2>
            <p className="text-sm text-muted-foreground">{t('hiddenForYou')}</p>
          </section>
        )}
      </div>
    </li>
  );
}
