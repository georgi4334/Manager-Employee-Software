import { Award } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { Skeleton, SkeletonCard, SkeletonGroup, SkeletonLines } from '@/components/ui/skeleton';

export function MySkillsLoading() {
  const { t } = useTranslation('skills');
  return (
    <SkeletonGroup label={t('loading')} className="space-y-4">
      <div className="space-y-4 rounded-xl glass p-4 md:p-6">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-6 w-3/5 rounded-full" />
      </div>
      <Skeleton className="h-11 w-full" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SkeletonCard rows={6} />
        <SkeletonCard rows={6} />
      </div>
    </SkeletonGroup>
  );
}

/** The shape of the cards in People. */
export function PeopleLoading() {
  const { t } = useTranslation('skills');
  return (
    <SkeletonGroup
      label={t('loading')}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
    >
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <div key={n} className="space-y-4 rounded-xl glass p-4">
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
          <SkeletonLines lines={3} />
        </div>
      ))}
    </SkeletonGroup>
  );
}

/** The shape of the categories in the catalog. */
export function CatalogLoading() {
  const { t } = useTranslation('skills');
  return (
    <SkeletonGroup label={t('loading')} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <SkeletonCard rows={6} />
      <SkeletonCard rows={6} />
    </SkeletonGroup>
  );
}

export function NoSkills({ text }: { text: string }) {
  return (
    <Card className="flex flex-col items-center gap-2 py-10 text-center">
      <Award className="size-8 text-muted-foreground" aria-hidden="true" />
      <p className="font-medium">{text}</p>
    </Card>
  );
}
