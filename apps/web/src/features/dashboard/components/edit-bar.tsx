import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** Stays in sight while the dashboard is arranged: add, reset, cancel and save. */
export function EditBar({
  saving,
  resetting,
  onAdd,
  onReset,
  onCancel,
  onSave,
}: {
  saving: boolean;
  resetting: boolean;
  onAdd: () => void;
  onReset: () => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { t } = useTranslation('dashboard');
  return (
    <section
      aria-label={t('editing')}
      className="motion-enter sticky top-20 z-[5] flex flex-wrap items-center justify-between gap-3 rounded-xl glass border-primary/30 p-3"
    >
      <p className="max-w-prose text-sm text-muted-foreground">{t('editHint')}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={onAdd}>
          <Plus className="size-4" aria-hidden="true" />
          {t('addWidget')}
        </Button>
        <Button variant="ghost" onClick={onReset} disabled={resetting}>
          {t('reset')}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          {t('cancel')}
        </Button>
        <Button onClick={onSave} disabled={saving}>
          {t('save')}
        </Button>
      </div>
    </section>
  );
}
