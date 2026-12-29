import { useEffect, useMemo, useState } from 'react';
import { formatRelativeTime, formatTimestampTitle } from '@/features/activity/formatRelativeTime';
import { GithubSignInPrompt, GITHUB_SIGN_IN_MESSAGE } from '@/features/activity/GithubSignInPrompt';
import { FilterSelect } from './FilterSelect';
import { AlertSourceIcon, RefreshIcon, ShieldAlertIcon } from './SecurityIcons';
import { loadSecurityAlerts } from './securityData';
import {
  SECURITY_SOURCE_LABELS,
  SECURITY_SOURCE_OPTIONS,
  filterAndSortSecurityRows,
  securitySeverityOptions,
  securityWidgetTitle,
  severityVariant,
  type SecurityAlertRow,
  type SecuritySeverityFilter,
  type SecuritySeverity,
  type SecuritySourceFilter,
  type SecurityView,
} from './types';

export interface SecurityAlertsWidgetProps {
  view: SecurityView;
  owner?: string;
  repo?: string;
}

function loadingLabel(source: SecuritySourceFilter): string {
  if (source === 'code-scanning') return 'Loading code scanning alerts…';
  if (source === 'secret-scanning') return 'Loading secret scanning alerts…';
  return 'Loading security alerts…';
}

function emptyLabel(source: SecuritySourceFilter): string {
  if (source === 'code-scanning') return 'No code scanning alerts yet.';
  if (source === 'secret-scanning') return 'No secret scanning alerts yet.';
  if (source === 'dependabot') return 'No Dependabot alerts yet.';
  return 'No security alerts yet.';
}

function alertHref(row: SecurityAlertRow): string {
  const { target, alert } = row;
  const repoPath = `/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}`;
  return `https://${target.host}${repoPath}/security/${alert.source}/${alert.number}`;
}

function detectionText(row: SecurityAlertRow): string {
  const parts: string[] = [];
  if (row.alert.toolName) parts.push(`Detected by ${row.alert.toolName}`);
  if (row.alert.locationPath) {
    parts.push(`in ${row.alert.locationPath}${row.alert.startLine ? `:${row.alert.startLine}` : ''}`);
  }
  return parts.join(' ');
}

function SeverityBadge({ severity }: { severity: SecuritySeverity }) {
  const label = severity[0].toUpperCase() + severity.slice(1);
  return (
    <span className={`inline-flex items-center rounded-medium px-1.5 py-0.5 text-caption font-medium ${severityVariant(severity)}`}>
      {label}
    </span>
  );
}

function AlertRowView({ row, showRepository }: { row: SecurityAlertRow; showRepository: boolean }) {
  const { target, alert } = row;
  const stateLabel = alert.state && alert.state !== 'open' ? 'Closed' : 'Open';
  const detection = detectionText(row);
  const accessibleDescription = [
    alert.source === 'code-scanning' ? null : stateLabel,
    SECURITY_SOURCE_LABELS[alert.source],
    `${target.owner}/${target.repo}`,
    alert.severity,
    detection,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <li className="mx-3">
      <a
        href={alertHref(row)}
        target="_blank"
        rel="noreferrer"
        aria-label={alert.title}
        aria-description={accessibleDescription}
        className="group relative flex min-w-0 items-start gap-3 rounded-medium px-2 py-2 text-default no-underline hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
      >
        <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center text-muted">
          <AlertSourceIcon source={alert.source} state={alert.state} size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block min-w-0 truncate text-body-ui font-medium text-default">{alert.title}</span>
          <span className="mt-0.5 inline-flex max-w-full flex-wrap items-center gap-1 text-body-small text-muted">
            {alert.source === 'code-scanning' ? null : (
              <>
                <span>{stateLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{SECURITY_SOURCE_LABELS[alert.source]}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>#{alert.number}</span>
            {alert.source === 'code-scanning' && alert.severity ? <SeverityBadge severity={alert.severity} /> : null}
            {showRepository ? (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {target.owner}/{target.repo}
                </span>
              </>
            ) : null}
            {alert.severity && alert.source !== 'code-scanning' ? (
              <>
                <span aria-hidden="true">·</span>
                <SeverityBadge severity={alert.severity} />
              </>
            ) : null}
          </span>
          {alert.source === 'code-scanning' && detection ? (
            <span data-selectable="true" className="mt-0.5 block break-all text-caption text-muted">
              {alert.toolName ? (
                <>
                  Detected by <strong className="font-semibold">{alert.toolName}</strong>
                </>
              ) : null}
              {alert.locationPath ? (
                <>
                  {alert.toolName ? ' ' : ''}in{' '}
                  <strong className="font-semibold">
                    {alert.locationPath}
                    {alert.startLine ? `:${alert.startLine}` : ''}
                  </strong>
                </>
              ) : null}
            </span>
          ) : null}
        </span>
        <time
          className="relative z-10 shrink-0 text-caption text-muted"
          dateTime={alert.createdAt}
          title={formatTimestampTitle(alert.createdAt)}
          aria-label={`Opened ${formatTimestampTitle(alert.createdAt)}`}
        >
          {formatRelativeTime(alert.createdAt, Date.now(), true)}
        </time>
      </a>
    </li>
  );
}

export function SecurityAlertsWidget({ view, owner, repo }: SecurityAlertsWidgetProps) {
  const title = securityWidgetTitle(view.source);
  const [sourceFilter, setSourceFilter] = useState<SecuritySourceFilter>(view.source ?? 'all');
  const [severityFilter, setSeverityFilter] = useState<SecuritySeverityFilter>('all');
  const [rows, setRows] = useState<SecurityAlertRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(true);
  const [reason, setReason] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setSourceFilter(view.source ?? 'all');
    setSeverityFilter('all');
    setLoading(true);
    setError(null);
    setReason(null);
    void loadSecurityAlerts(owner, repo, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setRows(result.rows);
      setSignedIn(result.signedIn);
      setReason(result.reason ?? null);
      setError(result.error ?? null);
      setTruncated(result.truncated === true);
      setLoading(false);
    });
    return () => controller.abort();
  }, [view.id, view.source, owner, repo, reloadToken]);

  const filteredRows = useMemo(() => filterAndSortSecurityRows(rows, sourceFilter, severityFilter), [rows, sourceFilter, severityFilter]);
  const showRepository = useMemo(() => {
    const keys = new Set(filteredRows.map((row) => `${row.target.owner}/${row.target.repo}`));
    return keys.size > 1;
  }, [filteredRows]);
  const filterChanged = sourceFilter !== (view.source ?? 'all') || severityFilter !== 'all';
  const filtersMatchNothing = !loading && !error && rows.length > 0 && filteredRows.length === 0 && filterChanged;
  const emptyMessage = filtersMatchNothing
    ? sourceFilter === 'code-scanning'
      ? 'No code scanning alerts match these filters.'
      : 'No security alerts match these filters.'
    : emptyLabel(sourceFilter);
  const severityOptions = useMemo(
    () => securitySeverityOptions(sourceFilter),
    [sourceFilter],
  );
  const filterGroupId = `widget-filters-${view.widgetId}`;
  const summaryId = `${view.widgetId}-summary`;

  const handleSourceChange = (nextSource: SecuritySourceFilter) => {
    setSourceFilter(nextSource);
    const allowed = securitySeverityOptions(nextSource).map((option) => option.value);
    if (!allowed.includes(severityFilter)) setSeverityFilter('all');
  };

  return (
    <section
      data-widget-card=""
      data-widget-id={view.widgetId}
      aria-label={title}
      className="@container/widget group/widget relative isolate flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-large border border-muted bg-default"
    >
      <div className="flex min-h-9 min-w-0 shrink-0 touch-none items-center gap-x-2 px-3 py-1">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 text-body-ui font-semibold">
          <span
            data-widget-title=""
            data-widget-title-text=""
            className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-body-ui font-semibold text-default"
          >
            {title}
          </span>
        </div>
        <button
          type="button"
          aria-label={`Refresh ${title.toLowerCase()}`}
          title="Refresh"
          onClick={() => setReloadToken((value) => value + 1)}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
        >
          <RefreshIcon size={14} />
        </button>
      </div>

      <div
        id={filterGroupId}
        role="group"
        aria-label={`${title} filters`}
        tabIndex={-1}
        className="relative z-20 mx-3 mb-2 flex min-h-0 min-w-0 shrink flex-wrap items-center gap-1.5 overflow-y-auto rounded-medium border border-muted bg-muted p-1.5 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
      >
        <FilterSelect
          label="Source"
          value={sourceFilter}
          options={SECURITY_SOURCE_OPTIONS}
          onChange={handleSourceChange}
        />
        <FilterSelect
          label="Severity"
          value={severityFilter}
          options={severityOptions}
          onChange={setSeverityFilter}
        />
      </div>

      <div
        tabIndex={-1}
        className="relative z-20 flex min-h-0 flex-1 flex-col gap-3 pb-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
      >
        <p id={summaryId} className="sr-only">
          {sourceFilter === 'code-scanning'
            ? 'Open code scanning alerts, ordered by severity and age where available.'
            : sourceFilter === 'all'
              ? 'Open security alerts, with secrets first, then severity and oldest first among loaded alerts.'
              : `Open ${SECURITY_SOURCE_LABELS[sourceFilter]} alerts, ordered by severity and age where available.`}{' '}
          Read-only; refreshes every minute.
        </p>

        {loading && rows.length === 0 ? (
          <div className="flex min-h-40 flex-1 items-center justify-center px-3">
            <p className="m-0 text-body-small text-muted">{loadingLabel(sourceFilter)}</p>
          </div>
        ) : null}

        {!loading && !signedIn ? (
          <div className="mx-3 flex min-h-40 flex-1 items-center">
            <GithubSignInPrompt
              compact
              className="w-full"
              message={reason ?? GITHUB_SIGN_IN_MESSAGE}
              description="Connect your GitHub account to load security alerts for your repositories."
            />
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="mx-3 flex items-start gap-2 rounded-medium border border-danger-muted bg-danger-muted px-3 py-2 text-body-ui text-default"
          >
            <ShieldAlertIcon size={16} className="mt-px shrink-0 text-danger" />
            <div className="min-w-0 flex-1">
              {error.startsWith("Couldn't") ? error : `Couldn't load security alerts. ${error}`}
            </div>
            <button
              type="button"
              onClick={() => setReloadToken((value) => value + 1)}
              className="shrink-0 rounded-small px-2 py-0.5 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
            >
              Retry
            </button>
          </div>
        ) : null}

        {truncated ? (
          <p className="mx-3 m-0 text-caption text-muted">Some alerts aren&apos;t shown because a repository page limit was reached.</p>
        ) : null}

        {!loading && !error && signedIn && filteredRows.length === 0 ? (
          <div className="group flex w-full flex-col items-center justify-center border border-default text-center text-muted rounded-large min-h-60 py-8 px-8">
            <div className="flex w-full max-w-2xl flex-col items-center justify-center">
              <div className="mb-3 text-muted" aria-hidden="true">
                <ShieldAlertIcon size={24} className="size-6" />
              </div>
              <div className="font-semibold text-default text-title-small">{emptyMessage}</div>
            </div>
          </div>
        ) : null}

        {filteredRows.length > 0 ? (
          <ul className="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 p-0" aria-label={`${title} alerts`}>
            {filteredRows.map((row) => (
              <AlertRowView key={`${row.target.owner}/${row.target.repo}:${row.alert.source}:${row.alert.number}`} row={row} showRepository={showRepository} />
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
