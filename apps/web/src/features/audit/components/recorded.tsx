import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/cn';

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const show = (value: unknown): string =>
  typeof value === 'string' ? value : JSON.stringify(value);

/**
 * What was stored with the entry (ids, field names, scopes): changed field names as chips, then one row per key with
 * the value before and after. Shown as stored, never interpreted.
 */
export function Recorded({ before, after }: { before: unknown; after: unknown }) {
  const { t } = useTranslation('audit');
  const b = asRecord(before);
  const a = asRecord(after);
  if ((before !== null && !b) || (after !== null && !a)) {
    // Not an object: show it as it is.
    return (
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {before !== null && <Value label={t('before')} value={show(before)} />}
        {after !== null && <Value label={t('after')} value={show(after)} />}
      </dl>
    );
  }
  const fields = [...new Set([...(asStrings(b?.fields) ?? []), ...(asStrings(a?.fields) ?? [])])];
  // A list of changed field names is shown once, as chips, whichever side holds it.
  const fieldsAsChips = fields.length > 0;
  const keys = [...new Set([...Object.keys(b ?? {}), ...Object.keys(a ?? {})])].filter(
    (k) => !(k === 'fields' && fieldsAsChips),
  );

  return (
    <div className="space-y-3 text-sm">
      {fields.length > 0 && (
        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold text-muted-foreground">{t('changedFields')}</h3>
          <ul className="flex flex-wrap gap-1.5" aria-label={t('changedFields')}>
            {fields.map((field) => (
              <li
                key={field}
                className="rounded-md bg-brand/12 px-2 py-0.5 font-mono text-xs text-foreground"
              >
                {field}
              </li>
            ))}
          </ul>
        </div>
      )}
      {keys.length > 0 && (
        <dl className="divide-y divide-border/70 overflow-hidden rounded-lg bg-surface-muted">
          {keys.map((key) => {
            const had = b && key in b;
            const has = a && key in a;
            return (
              <div key={key} className="grid gap-1 px-3 py-2 sm:grid-cols-[10rem_1fr] sm:gap-3">
                <dt className="font-medium">{key}</dt>
                <dd className="flex min-w-0 flex-wrap items-center gap-1.5 font-mono text-xs leading-5">
                  {had && (
                    <>
                      <span className="sr-only">{t('before')}: </span>
                      <span
                        className={cn(
                          'break-all rounded px-1.5',
                          has ? 'text-muted-foreground line-through decoration-danger/60' : '',
                        )}
                      >
                        {show(b![key])}
                      </span>
                    </>
                  )}
                  {had && has && (
                    <span aria-hidden="true" className="text-muted-foreground">
                      →
                    </span>
                  )}
                  {has && (
                    <>
                      <span className="sr-only">{t('after')}: </span>
                      <span className="break-all rounded bg-surface px-1.5">{show(a![key])}</span>
                    </>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </div>
  );
}

function asStrings(value: unknown): string[] | null {
  return Array.isArray(value) && value.every((v) => typeof v === 'string') ? value : null;
}

function Value({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-surface-muted p-3">
      <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
      <dd className="break-all font-mono text-xs leading-5">{value}</dd>
    </div>
  );
}
