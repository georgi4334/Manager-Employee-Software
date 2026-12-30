import type { ReviewDetail, Competency } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { ScoreBar } from './ui';

export type Part = NonNullable<ReviewDetail['self']>;

export function ReadPart({ part, competencies }: { part: Part; competencies: Competency[] }) {
  const { t } = useTranslation('reviews');
  const byId = new Map(part.ratings.map((r) => [r.competencyId, r]));
  return (
    <div className="space-y-4">
      <ul className="grid gap-3 sm:grid-cols-2">
        {competencies.map((c) => {
          const r = byId.get(c.id);
          return (
            <li key={c.id} className="space-y-2 rounded-lg border border-border bg-surface p-3">
              <p className="break-words font-medium">{c.name}</p>
              <ScoreBar score={r?.score ?? null} />
              {r?.comment && (
                <p className="whitespace-pre-line break-words border-l-2 border-border pl-2 text-sm text-muted-foreground">
                  {r.comment}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {part.summary && (
        <div className="space-y-1 rounded-lg bg-secondary p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t('summary.heading')}
          </p>
          <p className="whitespace-pre-line break-words text-sm">{part.summary}</p>
        </div>
      )}
    </div>
  );
}
