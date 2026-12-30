/** Where error alerts go (docs/adr/0048-backups-and-error-alerts.md). */
export interface SentryDsn {
  /** The public key: it may only send events, it reads nothing. */
  key: string;
  host: string;
  projectId: string;
}

/** The EU data region (Frankfurt): `https://<key>@o<organization>.ingest.de.sentry.io/<project>`. */
const EU_HOST = /^o\d+\.ingest\.de\.sentry\.io$/;

/** `null` for anything that is not a DSN of the EU region, so events never leave it by mistake. */
export function parseSentryDsn(value: string | undefined): SentryDsn | null {
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  const projectId = url.pathname.slice(1);
  const valid =
    url.protocol === 'https:' &&
    url.port === '' &&
    EU_HOST.test(url.hostname) &&
    /^\w+$/.test(url.username) &&
    /^\d+$/.test(projectId);
  return valid ? { key: url.username, host: url.hostname, projectId } : null;
}
