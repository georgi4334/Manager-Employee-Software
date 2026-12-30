import {
  WIDGET_DEFAULT_SPAN,
  type DashboardWidget,
  type GrantedPermissions,
} from '@intime/contracts';
import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SpanGlyph } from '@/features/dashboard/components/width-menu';
import { canUse, WIDGETS } from './widgets/widgets';

/** How the picker groups the catalog: figures on top, charts, then the list cards. */
export const PICKER_GROUPS = ['figures', 'charts', 'cards'] as const;
export type PickerGroup = (typeof PICKER_GROUPS)[number];

export const pickerGroup = (id: DashboardWidget): PickerGroup =>
  id.startsWith('stat_') ? 'figures' : id.startsWith('chart_') ? 'charts' : 'cards';

/** Accent- and case-insensitive "contains". */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * The widgets that are not on the dashboard yet, grouped and searchable (docs/adr/0044-dashboard-grid.md, "Adding").
 * Choosing one adds it at the end; the page then scrolls to it.
 */
export function WidgetPicker({
  open,
  onClose,
  missing,
  granted,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  missing: DashboardWidget[];
  granted: GrantedPermissions | undefined;
  onAdd: (id: DashboardWidget) => void;
}) {
  const { t } = useTranslation('dashboard');
  const [query, setQuery] = useState('');
  const title = (id: DashboardWidget) => t(`widgets.${id}.title`);
  const q = fold(query.trim());
  const shown = missing.filter((id) => !q || fold(title(id)).includes(q));
  return (
    <Modal
      open={open}
      onClose={() => {
        setQuery('');
        onClose();
      }}
      title={t('addTitle')}
      subtitle={t('pickerHint')}
    >
      {missing.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('allAdded')}</p>
      ) : (
        <>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label={t('pickerSearch')}
              placeholder={t('pickerSearch')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="pl-9"
            />
          </div>
          {shown.length === 0 && (
            <p className="text-sm text-muted-foreground">{t('pickerNoMatch', { query })}</p>
          )}
          {PICKER_GROUPS.map((group) => {
            const items = shown.filter((id) => pickerGroup(id) === group);
            if (items.length === 0) return null;
            return (
              <section key={group} aria-labelledby={`picker-${group}`} className="space-y-2">
                <h3
                  id={`picker-${group}`}
                  className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  {t(`pickerGroup.${group}`)}
                </h3>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {items.map((id) => {
                    const Icon = WIDGETS[id].icon;
                    const usable = canUse(WIDGETS[id], granted);
                    const span = WIDGET_DEFAULT_SPAN[id];
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          aria-label={t('add', { name: title(id) })}
                          onClick={() => {
                            setQuery('');
                            onAdd(id);
                          }}
                          className="glass glass-hover flex min-h-14 w-full items-center gap-3 rounded-xl p-2.5 text-left"
                        >
                          <span
                            aria-hidden="true"
                            className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"
                          >
                            <Icon className="size-5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{title(id)}</span>
                            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <SpanGlyph span={span} />
                              {t(`span.${span}`)}
                              {!usable && <> · {t('pickerHidden')}</>}
                            </span>
                          </span>
                          <Plus className="size-4 shrink-0 text-primary" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </>
      )}
    </Modal>
  );
}
