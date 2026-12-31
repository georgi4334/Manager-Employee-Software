import { useTranslation } from 'react-i18next';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';

/** Placeholders in the shape of the view that is loading. */
export function TasksSkeleton({ board }: { board: boolean }) {
  const { t } = useTranslation('tasks');
  return (
    <SkeletonGroup
      label={t('loading')}
      className={board ? 'grid gap-4 md:grid-cols-2 xl:grid-cols-4' : 'space-y-2'}
    >
      {board
        ? Array.from({ length: 4 }, (_, n) => (
            <div key={n} className="space-y-4 rounded-xl glass p-3.5">
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-1.5 w-full rounded-full" />
              <Skeleton className="h-4 w-24" />
              <div className="flex items-center gap-2 border-t border-border pt-3">
                <Skeleton className="size-7 shrink-0 rounded-full" />
                <Skeleton className="h-4 w-28" />
              </div>
            </div>
          ))
        : Array.from({ length: 3 }, (_, n) => (
            <div key={n} className="space-y-3 rounded-xl glass p-4">
              <div className="flex items-center gap-3">
                <Skeleton className="size-11 shrink-0 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/5" />
                  <Skeleton className="h-3 w-2/5" />
                </div>
              </div>
              <Skeleton className="h-6 w-full" />
            </div>
          ))}
    </SkeletonGroup>
  );
}
