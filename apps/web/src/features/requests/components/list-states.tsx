import { PackageOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { useRequestErrors } from '../hooks/use-request-errors';

export function RequestsLoading() {
  const { t } = useTranslation('requests');
  return (
    <SkeletonGroup label={t('loading')} className="space-y-3">
      {[0, 1, 2].map((n) => (
        <div key={n} className="space-y-3 rounded-xl glass p-4">
          <div className="flex items-center gap-3">
            <Skeleton className="size-11 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3.5 w-1/4" />
            </div>
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="h-4 w-4/5" />
        </div>
      ))}
    </SkeletonGroup>
  );
}

export function LoadFailed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation('requests');
  const errors = useRequestErrors();
  return (
    <Card className="space-y-3 text-center">
      <Alert tone="danger">{errors.apiError(error)}</Alert>
      <Button onClick={onRetry}>{t('retry')}</Button>
    </Card>
  );
}

export function NoRequests({ text }: { text: string }) {
  return (
    <Card className="flex flex-col items-center gap-2 py-10 text-center">
      <PackageOpen className="size-8 text-muted-foreground" aria-hidden="true" />
      <p className="font-medium">{text}</p>
    </Card>
  );
}
