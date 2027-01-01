import { SKILL_LEVELS } from '@intime/contracts';
import { Info } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { LevelBar } from './level-bar';

/** A button that explains the five levels, so that everybody means the same by them. */
export function LevelGuide() {
  const { t } = useTranslation('skills');
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Info className="size-4" aria-hidden="true" />
        {t('guide.title')}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t('guide.title')}>
        <ol className="space-y-4">
          {SKILL_LEVELS.map((level) => (
            <li key={level} className="flex items-center gap-4">
              <LevelBar level={level} className="w-20 shrink-0" />
              <div className="min-w-0">
                <p className="font-semibold">{t(`level.${level}`)}</p>
                <p className="break-words text-sm">{t(`guide.${level}`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </Modal>
    </>
  );
}
