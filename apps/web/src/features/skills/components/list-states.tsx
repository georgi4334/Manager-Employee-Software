import { Award } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { Skeleton, SkeletonCard, SkeletonGroup } from '@/components/ui/skeleton';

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

export function NoSkills({ text }: { text: string }) {
  return (
    <Card className="flex flex-col items-center gap-2 py-10 text-center">
      <Award className="size-8 text-muted-foreground" aria-hidden="true" />
      <p className="font-medium">{text}</p>
    </Card>
  );
}
