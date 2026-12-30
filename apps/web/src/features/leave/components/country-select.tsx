import { WORKSPACE_COUNTRIES } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatCountry } from '@/utils/format';

/** `other`: the code is typed by hand, so it may be unfinished. An empty code without `other` means everyone. */
export interface CountryChoice {
  code: string;
  other: boolean;
}

export const isCountryCode = (value: string) => /^[A-Za-z]{2}$/.test(value.trim());

const OTHER = 'other';

/** Countries by name; "Other country" asks for the two-letter code. */
export function CountrySelect({
  label,
  value,
  onChange,
  hint,
  everyoneLabel,
  extra,
  error,
}: {
  label: string;
  value: CountryChoice;
  onChange: (value: CountryChoice) => void;
  /** What the choice is used for. */
  hint?: string;
  /** Offers an empty choice, e.g. everyone. */
  everyoneLabel?: string;
  /** Another country to list, e.g. the workspace default. */
  extra?: string | null;
  error?: string;
}) {
  const { t, i18n } = useTranslation('leave');
  const language = i18n.resolvedLanguage ?? 'en';
  const codes = new Set<string>(WORKSPACE_COUNTRIES);
  if (extra) codes.add(extra);
  if (!value.other && value.code) codes.add(value.code);

  return (
    <>
      <Field label={label} hint={hint}>
        {(field) => (
          <Select
            id={field.id}
            aria-describedby={field['aria-describedby']}
            value={value.other ? OTHER : value.code}
            onChange={(event) =>
              onChange(
                event.target.value === OTHER
                  ? { code: '', other: true }
                  : { code: event.target.value, other: false },
              )
            }
          >
            {everyoneLabel && <option value="">{everyoneLabel}</option>}
            {[...codes].map((code) => (
              <option key={code} value={code}>
                {formatCountry(code, language)}
              </option>
            ))}
            <option value={OTHER}>{t('settings.holidays.otherCountry')}</option>
          </Select>
        )}
      </Field>
      {value.other && (
        <Field
          label={t('settings.holidays.countryCode')}
          hint={t('settings.holidays.countryCodeHint')}
          error={error}
        >
          {(field) => (
            <Input
              {...field}
              maxLength={2}
              autoComplete="off"
              className="uppercase"
              value={value.code}
              onChange={(event) => onChange({ code: event.target.value, other: true })}
            />
          )}
        </Field>
      )}
    </>
  );
}
