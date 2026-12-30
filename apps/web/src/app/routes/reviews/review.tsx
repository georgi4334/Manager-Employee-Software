import { CalendarRange, UserPen, UsersRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { BackLink } from '@/components/ui/back-link';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmployeeAvatar } from '@/components/ui/employee-avatar';
import { SkeletonGroup, Skeleton } from '@/components/ui/skeleton';
import { paths } from '@/config/paths';
import { useReview } from '@/features/reviews/api/get-review';
import { useReopen } from '@/features/reviews/api/reopen';
import { Calibration } from '@/features/reviews/components/calibration';
import { PartCard } from '@/features/reviews/components/part-card';
import { PartEditor } from '@/features/reviews/components/part-editor';
import { type Part, ReadPart } from '@/features/reviews/components/read-part';
import {
  STATUS_STYLE,
  StatusPill,
  DateFact,
  ReviewSteps,
  RatingDots,
} from '@/features/reviews/components/ui';
import { useReviewErrors } from '@/features/reviews/hooks/use-review-errors';
import { valuesOfPart } from '@/features/reviews/utils/forms';
import { isApiError } from '@/lib/api-error';
import { cn } from '@/utils/cn';
import { formatDate, formatDay } from '@/utils/format';

export default function ReviewDetailPage() {
  const { id = '' } = useParams();
  const { t, i18n } = useTranslation('reviews');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useReviewErrors();
  const query = useReview(id);
  const reopen = useReopen(id);
  const review = query.data;

  if (query.isPending) {
    return (
      <SkeletonGroup label={t('loading')} className="mx-auto max-w-5xl space-y-4">
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </SkeletonGroup>
    );
  }
  if (query.isError || !review) {
    return (
      <Card className="mx-auto max-w-3xl space-y-3 text-center">
        <Alert tone="danger">
          {isApiError(query.error, 'NOT_FOUND') ? t('notFound') : errors.apiError(query.error)}
        </Alert>
        <BackLink to={paths.reviews.list.getHref()} className="self-center">
          {t('back')}
        </BackLink>
      </Card>
    );
  }
  const name = `${review.employee.firstName} ${review.employee.lastName}`;
  const competencies = review.cycleDetail.competencies;
  // Only the employee gets `null` here: the state of the manager part is not theirs to know before release.
  const awaitingRelease = review.managerSubmitted === null;

  const partState = (part: Part | null, hidden = false) =>
    hidden
      ? { text: t('part.hidden'), tone: 'muted' as const }
      : part?.submittedAt
        ? {
            text: t('part.submitted', {
              date: formatDate(part.submittedAt, language, { dateStyle: 'medium' }),
            }),
            tone: 'done' as const,
          }
        : { text: t('part.notSubmitted'), tone: 'open' as const };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <BackLink to={paths.reviews.list.getHref()}>{t('back')}</BackLink>
      <section
        aria-label={t('detail.title', { name, cycle: review.cycle.name })}
        className="relative overflow-hidden rounded-xl glass p-4 pl-5 sm:p-6 sm:pl-7"
      >
        <span
          aria-hidden="true"
          className={cn('absolute inset-y-0 left-0 w-1.5', STATUS_STYLE[review.cycle.status].edge)}
        />
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1 space-y-4">
            <div className="flex items-start gap-3">
              <EmployeeAvatar
                firstName={review.employee.firstName}
                lastName={review.employee.lastName}
                className="size-14 text-lg"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <StatusPill status={review.cycle.status} />
                <h1 className="break-words text-2xl font-semibold">
                  {t('detail.title', { name, cycle: review.cycle.name })}
                </h1>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <DateFact icon={CalendarRange}>
                {t('detail.period', {
                  from: formatDay(review.cycleDetail.periodStart, language),
                  to: formatDay(review.cycleDetail.periodEnd, language),
                })}
              </DateFact>
              <DateFact icon={UserPen}>
                {t('detail.selfDue', { date: formatDay(review.cycleDetail.selfDue, language) })}
              </DateFact>
              <DateFact icon={UsersRound}>
                {t('detail.managerDue', {
                  date: formatDay(review.cycleDetail.managerDue, language),
                })}
              </DateFact>
            </div>
            <ReviewSteps review={review} />
          </div>
          <div className="flex shrink-0 flex-col items-center justify-center gap-2 rounded-xl bg-secondary p-4 text-center lg:w-56">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t('detail.finalLabel')}
            </p>
            {review.finalRating !== null ? (
              <>
                <p className="text-4xl font-bold tabular-nums">
                  {review.finalRating}
                  <span className="text-base font-medium text-muted-foreground">/5</span>
                </p>
                <RatingDots rating={review.finalRating} />
                <p className="text-sm font-medium">
                  {t('detail.final', {
                    rating: review.finalRating,
                    words: t(`score.${String(review.finalRating) as '1'}`),
                  })}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{t('card.noFinal')}</p>
            )}
          </div>
        </div>
      </section>

      <PartCard icon={UserPen} heading={t('self.heading')} state={partState(review.self)}>
        {review.canWriteSelf ? (
          <PartEditor
            key={JSON.stringify(review.self)}
            reviewId={review.id}
            kind="self"
            competencies={competencies}
            initial={valuesOfPart(review.self)}
          />
        ) : review.self ? (
          <ReadPart part={review.self} competencies={competencies} />
        ) : (
          <p className="text-sm text-muted-foreground">{t('self.notSubmitted')}</p>
        )}
      </PartCard>

      <PartCard
        icon={UsersRound}
        heading={t('manager.heading')}
        state={partState(review.manager, awaitingRelease && !review.manager)}
      >
        {review.canWriteManager ? (
          <PartEditor
            key={JSON.stringify(review.manager)}
            reviewId={review.id}
            kind="manager"
            competencies={competencies}
            initial={valuesOfPart(review.manager, review.manager?.overallRating ?? null)}
          />
        ) : review.manager ? (
          <>
            <ReadPart part={review.manager} competencies={competencies} />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <p className="flex items-center gap-2 text-sm font-medium">
                {t('manager.overallIs', { rating: review.manager.overallRating ?? '—' })}
                {review.manager.overallRating !== null && (
                  <RatingDots rating={review.manager.overallRating} />
                )}
              </p>
              {review.manager.author && (
                <p className="text-xs text-muted-foreground">
                  {t('manager.author', {
                    name: `${review.manager.author.firstName} ${review.manager.author.lastName}`,
                  })}
                </p>
              )}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {awaitingRelease ? t('manager.afterRelease') : t('manager.notSubmitted')}
          </p>
        )}
      </PartCard>

      {(review.canCalibrate || review.calibratedRating !== null) && <Calibration review={review} />}

      {review.canReopen && (
        <Card className="space-y-2">
          <h2 className="text-base font-semibold">{t('reopen.heading')}</h2>
          {reopen.isError && <Alert tone="danger">{errors.apiError(reopen.error)}</Alert>}
          <div className="flex flex-wrap gap-2">
            {review.self?.submittedAt && (
              <Button
                variant="secondary"
                disabled={reopen.isPending}
                onClick={() => reopen.mutate('self')}
              >
                {t('reopen.self')}
              </Button>
            )}
            {review.manager?.submittedAt && (
              <Button
                variant="secondary"
                disabled={reopen.isPending}
                onClick={() => reopen.mutate('manager')}
              >
                {t('reopen.manager')}
              </Button>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
