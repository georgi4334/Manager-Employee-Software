import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { BackLink } from '@/components/ui/back-link';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { paths } from '@/config/paths';
import { useMeeting } from '@/features/one-on-ones/api/get-meeting';
import { useUpdateMeeting } from '@/features/one-on-ones/api/update-meeting';
import { ActionItems } from '@/features/one-on-ones/components/action-items';
import { MeetingSummary } from '@/features/one-on-ones/components/meeting-card';
import { NotesForm } from '@/features/one-on-ones/components/notes-form';
import { WhenForm } from '@/features/one-on-ones/components/when-form';
import { useMeetingErrors } from '@/features/one-on-ones/hooks/use-meeting-errors';
import { isApiError } from '@/lib/api-error';

export default function MeetingDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation('meetings');
  const errors = useMeetingErrors();
  const query = useMeeting(id);
  const update = useUpdateMeeting(id);
  const [moving, setMoving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saved, setSaved] = useState(false);
  const meeting = query.data;

  if (query.isPending) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t('loading')}
      </p>
    );
  }
  if (query.isError || !meeting) {
    return (
      <Card className="mx-auto max-w-3xl space-y-3 text-center">
        <Alert tone="danger">
          {isApiError(query.error, 'NOT_FOUND') ? t('notFound') : errors.apiError(query.error)}
        </Alert>
        <BackLink to={paths.oneOnOnes.list.getHref()} className="self-center">
          {t('back')}
        </BackLink>
      </Card>
    );
  }
  const person = `${meeting.other.firstName} ${meeting.other.lastName}`;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <BackLink to={paths.oneOnOnes.list.getHref()}>{t('back')}</BackLink>
      <Card className="space-y-3">
        <MeetingSummary
          meeting={meeting}
          title={
            <h1 className="break-words text-2xl font-semibold leading-tight">
              {t('card.with', { name: person })}
            </h1>
          }
        />
        {meeting.status === 'cancelled' && <Alert tone="info">{t('rule.cancelled')}</Alert>}
        {moving && meeting.canEdit ? (
          <WhenForm meeting={meeting} onDone={() => setMoving(false)} />
        ) : (
          meeting.canEdit && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setMoving(true)}>
                {t('when.change')}
              </Button>
              {meeting.status === 'scheduled' && (
                <Button
                  variant="secondary"
                  disabled={update.isPending}
                  onClick={() => update.mutate({ status: 'done' })}
                >
                  {t('markDone')}
                </Button>
              )}
              {confirming ? (
                <>
                  <Button
                    disabled={update.isPending}
                    onClick={() =>
                      update.mutate(
                        { status: 'cancelled' },
                        { onSuccess: () => setConfirming(false) },
                      )
                    }
                  >
                    {t('confirmCancel')}
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirming(false)}>
                    {t('form.cancel')}
                  </Button>
                </>
              ) : (
                <Button variant="ghost" onClick={() => setConfirming(true)}>
                  {t('cancelMeeting')}
                </Button>
              )}
            </div>
          )
        )}
        {update.isError && <Alert tone="danger">{errors.apiError(update.error)}</Alert>}
      </Card>

      {meeting.canEdit ? (
        <Card>
          <NotesForm
            key={`${meeting.agenda}|${meeting.sharedNotes}|${meeting.privateNotes}`}
            meeting={meeting}
            saved={saved}
            onSaved={setSaved}
          />
        </Card>
      ) : (
        <Card className="space-y-2">
          <h2 className="text-base font-semibold">{t('notes.title')}</h2>
          <p className="whitespace-pre-line break-words text-sm">{meeting.agenda ?? '—'}</p>
          <p className="whitespace-pre-line break-words text-sm">{meeting.sharedNotes ?? '—'}</p>
        </Card>
      )}
      <Card>
        <ActionItems meeting={meeting} />
      </Card>
    </div>
  );
}
