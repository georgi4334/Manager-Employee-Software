import type { ReviewDetail } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { useCalibrate } from '../api/calibrate';
import { useReviewErrors } from '../hooks/use-review-errors';
import { ScoreSelect } from './score-select';

export function Calibration({ review }: { review: ReviewDetail }) {
  const { t } = useTranslation('reviews');
  const errors = useReviewErrors();
  const calibrate = useCalibrate(review.id);
  const [rating, setRating] = useState(
    review.calibratedRating === null ? '' : String(review.calibratedRating),
  );
  return (
    <Card className="space-y-3">
      <h2 className="text-base font-semibold">{t('calibration.heading')}</h2>
      <p className="text-sm text-muted-foreground">
        {t('calibration.managerRating', { rating: review.manager?.overallRating ?? '—' })}
      </p>
      {review.canCalibrate ? (
        <form
          noValidate
          aria-label={t('calibration.heading')}
          className="space-y-3"
          onSubmit={(ev) => {
            ev.preventDefault();
            calibrate.mutate(rating === '' ? null : Number(rating));
          }}
        >
          <Field label={t('calibration.rating')} hint={t('calibration.hint')}>
            {(field) => (
              <ScoreSelect
                {...field}
                emptyLabel={t('calibration.none')}
                value={rating}
                onChange={(e) => setRating(e.target.value)}
              />
            )}
          </Field>
          {calibrate.isError && <Alert tone="danger">{errors.apiError(calibrate.error)}</Alert>}
          <Button type="submit" disabled={calibrate.isPending}>
            {t('calibration.save')}
          </Button>
        </form>
      ) : (
        <p className="text-sm">
          {t('calibration.current', { rating: review.calibratedRating ?? '—' })}
        </p>
      )}
    </Card>
  );
}
