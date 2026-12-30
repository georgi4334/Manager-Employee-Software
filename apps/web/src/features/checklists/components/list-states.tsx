import { ClipboardList } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { SkeletonGroup, SkeletonCard } from '@/components/ui/skeleton';

// ----- shared ------------------------------------------------------------------------------------

export function Loading() {
  const { t } = useTranslation('checklists');
  return (
    <SkeletonGroup label={t('loading')} className="grid gap-3 sm:grid-cols-2">
      <SkeletonCard rows={3} />
      <SkeletonCard rows={3} />
    </SkeletonGroup>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <Card className="flex flex-col items-center gap-2 py-10 text-center">
      <ClipboardList className="size-8 text-muted-foreground" aria-hidden="true" />
      <p className="font-medium">{text}</p>
    </Card>
  );
}
