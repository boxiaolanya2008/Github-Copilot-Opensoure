import { useId, useMemo, useRef, useState } from 'react';
import {
  formatByteSize,
  formatShortDateTime,
  type PlatformChecksCanaryState,
  type PlatformDataDiagnosticsSnapshot,
  type PlatformDataEvent,
  type PlatformDataEventItem,
  type PlatformDataItemInspection,
  type PlatformSyncScope,
} from '@shared/domain/diagnostics';
import { CheckIcon, CopyIcon, RefreshIcon } from './icons';
import { HealthRowGroup } from './HealthCheckRows';
import { IconButton, UiButton } from './ui';
import { copyTextToClipboard } from './clipboard';
import { usePlatformDataDiagnostics } from './diagnosticsHooks';
import { showToast } from '@/stores/notificationStore';

const SURFACE_OPTIONS = [
  ['all', 'All surfaces'],
  ['my_work_search', 'My work search'],
  ['my_work_summary', 'My work summary'],
  ['home', 'Home'],
  ['quick_open_issues', 'Quick Open issues'],
  ['quick_open_prs', 'Quick Open pull requests'],
  ['hash_mentions', 'Hash mentions'],
  ['resource_subscription', 'Detail subscriptions'],
  ['platform_sync', 'Platform sync'],
  ['frontend_detail_cache', 'Frontend detail cache'],
] as const;

const SOURCE_OPTIONS = [
  ['all', 'All sources'],
  ['local', 'Local'],
  ['network', 'Network'],
  ['network_fallback', 'Network fallback'],
  ['mixed', 'Mixed'],
] as const;

const TIER_OPTIONS = [
  ['all', 'All tiers'],
  ['memory', 'Frontend memory'],
  ['platform_store_summary', 'Platform store summary'],
  ['platform_store_detail', 'Platform store detail'],
  ['network', 'Network'],
] as const;

const RESULT_OPTIONS = [
  ['all', 'All results'],
  ['hit', 'Hit'],
  ['stale_hit', 'Stale hit'],
  ['miss', 'Miss'],
  ['unsupported', 'Unsupported'],
  ['fallback', 'Fallback'],
  ['skipped', 'Skipped'],
] as const;

const SURFACE_LABELS: Record<string, string> = Object.fromEntries(SURFACE_OPTIONS);
const SOURCE_LABELS: Record<string, string> = Object.fromEntries(SOURCE_OPTIONS.map(([value, label]) => [value, label]));
const TIER_LABELS: Record<string, string> = Object.fromEntries(TIER_OPTIONS);
const RESULT_LABELS: Record<string, string> = Object.fromEntries(RESULT_OPTIONS);

function titleCaseWords(value: string): string {
  if (!value) return '';
  return value
    .split('_')
    .map((part) => (part.length > 0 ? part.charAt(0).toUpperCase() + part.slice(1) : part))
    .join(' ');
}

const SURFACE_MAP: Record<string, string> = {
  quick_open_prs: 'quick_open_prs',
};

function normalizeSurface(value: string): string {
  return SURFACE_MAP[value] ?? value;
}

function parseItemReference(input: string, kind: 'issue' | 'pull_request'): PlatformDataEventItem | null {
  const trimmed = input.trim();
  const match = /^([^/\s#]+)\/([^/\s#]+)#(\d+)$/.exec(trimmed);
  if (!match) return null;
  const number = Number(match[3]);
  if (!Number.isInteger(number) || number <= 0) return null;
  return { kind, owner: match[1], repo: match[2], number };
}

function itemLabel(item: PlatformDataEventItem): string {
  return `${item.owner}/${item.repo}#${item.number}`;
}

function canaryStateLabel(state: PlatformChecksCanaryState): string {
  const label = titleCaseWords(state.state);
  return state.outcome ? `${label}, ${titleCaseWords(state.outcome)}` : label;
}

function canaryStatusText(canary: PlatformChecksCanaryState | undefined): string {
  if (!canary) return 'No checks canary request has been armed for this pull request.';
  if (canary.state === 'arming') return 'Arming checks canary.';
  return `Checks canary ${canaryStateLabel(canary)}.`;
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly (readonly [string, string])[];
}) {
  return (
    <label className="flex min-w-0 items-center gap-2 text-body-small text-muted">
      <span className="shrink-0">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-7 w-full min-w-0 rounded-medium border border-default bg-default px-2 text-body-small text-default @md:w-auto @md:min-w-36"
      >
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );
}

function SyncScopesTable({ scopes }: { scopes: PlatformSyncScope[] }) {
  if (scopes.length === 0) {
    return <p className="rounded-medium border border-muted p-4 text-body-small text-muted">No platform sync scopes have been recorded yet.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-medium border border-muted">
      <table aria-label="Platform data sync scopes" className="w-full min-w-[760px] border-collapse text-left">
        <thead className="border-b border-subtle-opaque text-body-small font-medium text-muted">
          <tr>
            <th className="px-3 py-2">Account</th>
            <th className="px-3 py-2">Repository</th>
            <th className="px-3 py-2">Kind</th>
            <th className="px-3 py-2">Coverage</th>
            <th className="px-3 py-2">Refresh</th>
            <th className="px-3 py-2">Last success</th>
          </tr>
        </thead>
        <tbody>
          {scopes.map((scope) => (
            <tr key={`${scope.account}-${scope.repository}-${scope.kind}`} className="border-b border-subtle-opaque text-body-small last:border-b-0">
              <td className="px-3 py-2 text-default">{scope.account}</td>
              <td className="px-3 py-2 font-mono text-default">{scope.repository}</td>
              <td className="px-3 py-2 text-muted">{titleCaseWords(scope.kind)}</td>
              <td className="px-3 py-2 text-muted">{titleCaseWords(scope.coverage)}</td>
              <td className="px-3 py-2 text-muted">{titleCaseWords(scope.refresh)}</td>
              <td className="px-3 py-2 text-muted">{scope.lastSuccessAt ? formatShortDateTime(scope.lastSuccessAt) : 'Never'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EventsTable({ events }: { events: PlatformDataEvent[] }) {
  return (
    <div className="overflow-x-auto rounded-medium border border-muted">
      <table aria-label="Recent platform data events" className="w-full min-w-[980px] border-collapse text-left">
        <thead className="border-b border-subtle-opaque text-body-small font-medium text-muted">
          <tr>
            <th className="px-3 py-2">Time</th>
            <th className="px-3 py-2">Surface</th>
            <th className="px-3 py-2">Operation</th>
            <th className="px-3 py-2">Source</th>
            <th className="px-3 py-2">Cache tier</th>
            <th className="px-3 py-2">Trigger</th>
            <th className="px-3 py-2">Result</th>
            <th className="px-3 py-2 text-right">Latency</th>
            <th className="px-3 py-2">Item</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => (
            <tr key={event.id} className="border-b border-subtle-opaque text-body-small last:border-b-0">
              <td className="whitespace-nowrap px-3 py-2 text-muted">{formatShortDateTime(event.at)}</td>
              <td className="px-3 py-2 text-default">{SURFACE_LABELS[event.surface] ?? titleCaseWords(event.surface)}</td>
              <td className="px-3 py-2 text-default">{titleCaseWords(event.operation)}</td>
              <td className="px-3 py-2 text-muted">{SOURCE_LABELS[event.source] ?? titleCaseWords(event.source)}</td>
              <td className="px-3 py-2 text-muted">{TIER_LABELS[event.tier] ?? titleCaseWords(event.tier)}</td>
              <td className="px-3 py-2 text-muted">{titleCaseWords(event.trigger)}</td>
              <td className="px-3 py-2 text-muted">{RESULT_LABELS[event.result] ?? titleCaseWords(event.result)}</td>
              <td className="px-3 py-2 text-right tabular-nums text-muted">
                {event.latencyMs !== undefined ? `${Math.round(event.latencyMs)} ms` : '—'}
              </td>
              <td className="px-3 py-2 font-mono text-muted">{event.item ? itemLabel(event.item) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ChecksCanarySection({
  inspection,
  checksShadow,
  canaryAnnouncement,
  canaryRequestStatus,
  onArmChecksCanary,
}: {
  inspection: PlatformDataItemInspection;
  checksShadow: PlatformDataDiagnosticsSnapshot['overview']['checksShadow'];
  canaryAnnouncement?: string | null;
  canaryRequestStatus: 'idle' | 'pending' | 'unconfirmed';
  onArmChecksCanary?: (item: PlatformDataEventItem) => void;
}) {
  const descriptionId = useId();
  const statusId = useId();
  const canary = inspection.checksCanary;
  const busy = canary?.state === 'arming' || canary?.state === 'requested' || canaryRequestStatus === 'pending';
  const unavailable = inspection.checksCanaryAvailability === 'unavailable';
  const hint = unavailable
    ? 'Checks canary arming is unavailable in this diagnostics host.'
    : checksShadow.runtimeState !== 'active' || checksShadow.authorityState !== 'shadow'
      ? 'Checks Shadow must be active with Shadow authority.'
      : busy
        ? 'A checks canary request is being armed.'
        : canaryRequestStatus === 'unconfirmed'
          ? 'The checks canary request is unconfirmed. Refresh platform data diagnostics before trying again.'
          : canary
            ? 'This pull request already has an active checks canary request.'
            : 'Checks canary rollout is disabled.';
  const statusTextValue =
    canaryRequestStatus === 'unconfirmed'
      ? 'The arm request was sent, but no confirmation arrived within 30 seconds. Refresh platform data diagnostics to check for a late response or durable result.'
      : canaryAnnouncement || canaryStatusText(canary);
  return (
    <div data-testid="platform-checks-canary" className="mt-4 rounded-medium border border-muted bg-default p-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h4 className="font-medium text-body-small text-default">Normalized checks canary</h4>
          <p id={descriptionId} className="mt-1 text-body-small text-muted">
            Backend-only comparison for the next eligible Checks Shadow job. The legacy checks path remains product authority; this does not enable actions, change cohorts, or issue another GitHub request.
          </p>
        </div>
        <UiButton
          size="small"
          variant="default"
          aria-disabled={busy || unavailable || undefined}
          disabled={busy || unavailable}
          aria-describedby={descriptionId}
          onClick={() => onArmChecksCanary?.({ kind: 'pull_request', owner: inspection.owner, repo: inspection.repo, number: inspection.number })}
        >
          Arm checks canary
        </UiButton>
      </div>
      <p id={statusId} role="status" className="mt-2 text-body-small text-muted">
        {statusTextValue}
      </p>
      <p id={`${statusId}-hint`} className="mt-1 text-body-small text-muted">
        {hint}
      </p>
    </div>
  );
}

function ItemInspector({
  snapshot,
  onInspect,
  onArmChecksCanary,
  canaryAnnouncement,
  canaryRequestStatus,
}: {
  snapshot: PlatformDataDiagnosticsSnapshot;
  onInspect: (item: PlatformDataEventItem) => void;
  onArmChecksCanary: (item: PlatformDataEventItem) => void;
  canaryAnnouncement?: string | null;
  canaryRequestStatus: 'idle' | 'pending' | 'unconfirmed';
}) {
  const [reference, setReference] = useState('');
  const [kind, setKind] = useState<'issue' | 'pull_request'>('issue');
  const [error, setError] = useState<string | null>(null);
  const headingId = useId();
  const descriptionId = useId();
  const inputId = useId();
  const kindId = useId();
  const [announcement, setAnnouncement] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const item = parseItemReference(reference, kind);
    if (!item) {
      setError('Enter a reference like owner/repo#123.');
      inputRef.current?.focus();
      return;
    }
    setError(null);
    setAnnouncement(`Platform data inspection loaded for ${item.owner}/${item.repo} #${item.number}.`);
    onInspect(item);
  };

  const inspection = snapshot.itemInspection;
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="font-semibold text-body-ui text-default">
        Item inspector
      </h2>
      <p id={descriptionId} className="mt-1 text-body-small text-muted">
        Inspect local summary, full-detail, refresh, and mutation state without exposing stored title or body content.
      </p>
      <form className="mt-3 grid grid-cols-1 gap-3 @md:grid-cols-[minmax(0,1fr)_10rem_auto] @md:items-end" onSubmit={handleSubmit}>
        <div className="min-w-0">
          <label htmlFor={inputId} className="mb-1 block text-body-small font-medium text-default">
            Item reference
          </label>
          <input
            id={inputId}
            ref={inputRef}
            value={reference}
            onChange={(event) => {
              setReference(event.target.value);
              if (error) setError(null);
            }}
            placeholder="owner/repo#123"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${inputId}-error` : undefined}
            className="h-8 w-full rounded-medium border border-default bg-default px-2 text-body-ui text-default outline-2 -outline-offset-2 outline-focus-default"
          />
          {error ? (
            <p id={`${inputId}-error`} role="alert" className="mt-1 text-body-small text-danger">
              {error}
            </p>
          ) : null}
        </div>
        <div>
          <span id={kindId} className="mb-1 block text-body-small font-medium text-default">
            Item kind
          </span>
          <select
            aria-labelledby={kindId}
            value={kind}
            onChange={(event) => setKind(event.target.value as 'issue' | 'pull_request')}
            className="h-8 w-full rounded-medium border border-default bg-default px-2 text-body-ui text-default"
          >
            <option value="issue">Issue</option>
            <option value="pull_request">Pull request</option>
          </select>
        </div>
        <UiButton type="submit" variant="primary" size="medium">
          Inspect item
        </UiButton>
      </form>
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
      {inspection ? (
        <div className="mt-3 rounded-medium border border-muted bg-default p-4">
          <h3 className="font-semibold text-body-ui text-default">
            <span data-selectable="true">{`${inspection.owner}/${inspection.repo}#${inspection.number}`}</span>
          </h3>
          <dl className="mt-3 grid max-w-2xl gap-2">
            <HealthRowGroup label="Summary exists" value={inspection.summaryExists ? 'Yes' : 'No'} />
            <HealthRowGroup label="Full detail available" value={inspection.fullDetailExists ? 'Yes' : 'No'} />
            <HealthRowGroup
              label="Last fetched"
              value={inspection.lastFetchedAt ? formatShortDateTime(inspection.lastFetchedAt) : 'Never'}
              selectable
            />
            <HealthRowGroup
              label="Last successful sync"
              value={inspection.lastSuccessAt ? formatShortDateTime(inspection.lastSuccessAt) : 'Never'}
              selectable
            />
            <HealthRowGroup label="Source" value={inspection.status ? titleCaseWords(inspection.status.source) : 'Unknown'} />
            <HealthRowGroup
              label="Coverage / freshness"
              value={
                inspection.status
                  ? `${titleCaseWords(inspection.status.coverage)} / ${titleCaseWords(inspection.status.dataAge)}`
                  : 'Unknown'
              }
            />
            <HealthRowGroup
              label="Refresh"
              value={
                inspection.refreshPending === true
                  ? 'Pending'
                  : inspection.refreshPending === false && inspection.status
                    ? titleCaseWords(inspection.status.refreshState)
                    : inspection.refreshPending === false
                      ? 'Idle'
                      : 'Unknown'
              }
            />
            <HealthRowGroup label="Alive state" value={inspection.live === true ? 'Live' : inspection.live === false ? 'Not live' : 'Unknown'} />
            <HealthRowGroup label="Unresolved mutations" value={inspection.unresolvedMutations.length} />
          </dl>
          {inspection.kind === 'pull_request' ? (
            <ChecksCanarySection
              inspection={inspection}
              checksShadow={snapshot.overview.checksShadow}
              canaryAnnouncement={canaryAnnouncement}
              canaryRequestStatus={canaryRequestStatus}
              onArmChecksCanary={onArmChecksCanary}
            />
          ) : null}
          {inspection.unresolvedMutations.length > 0 ? (
            <div className="mt-4">
              <h4 className="mb-2 font-medium text-body-small text-default">Unresolved mutation details</h4>
              <div className="overflow-x-auto rounded-medium border border-muted">
                <table aria-label="Unresolved platform mutations" className="w-full min-w-[520px] border-collapse text-left">
                  <thead className="border-b border-subtle-opaque text-body-small font-medium text-muted">
                    <tr>
                      <th className="px-3 py-2">ID</th>
                      <th className="px-3 py-2">Operation</th>
                      <th className="px-3 py-2">State</th>
                      <th className="px-3 py-2 text-right">Attempts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspection.unresolvedMutations.map((mutation) => (
                      <tr key={mutation.id} className="border-b border-subtle-opaque text-body-small last:border-b-0">
                        <td className="px-3 py-2 font-mono text-default">{mutation.id}</td>
                        <td className="px-3 py-2 text-default">{titleCaseWords(mutation.operation)}</td>
                        <td className="px-3 py-2 text-muted">{titleCaseWords(mutation.state)}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-muted">{mutation.attemptCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="mt-3 rounded-medium border border-muted p-4 text-body-small text-muted">
          Enter an item reference to inspect its local platform data state.
        </p>
      )}
    </section>
  );
}

function PlatformDataContent({
  snapshot,
  onArmChecksCanary,
  onClearRecent,
  onInspect,
  canaryAnnouncement,
  canaryRequestStatus,
}: {
  snapshot: PlatformDataDiagnosticsSnapshot | null;
  onArmChecksCanary: (item: PlatformDataEventItem) => void;
  onClearRecent: () => void;
  onInspect: (item: PlatformDataEventItem) => void;
  canaryAnnouncement?: string | null;
  canaryRequestStatus: 'idle' | 'pending' | 'unconfirmed';
}) {
  const [surface, setSurface] = useState('all');
  const [tier, setTier] = useState('all');
  const [source, setSource] = useState('all');
  const [result, setResult] = useState('all');

  const filteredEvents = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.recentEvents.filter(
      (event) =>
        (result === 'all' || event.result === result) &&
        (source === 'all' || event.source === source) &&
        (surface === 'all' || normalizeSurface(surface) === event.surface) &&
        (tier === 'all' || event.tier === tier),
    );
  }, [snapshot, result, source, surface, tier]);

  if (snapshot === null) {
    return <p className="text-body-ui text-muted">Loading platform data diagnostics...</p>;
  }
  const { checksShadow, database, issueShadow, mutations } = snapshot.overview;
  const hasFilters = surface !== 'all' || tier !== 'all' || source !== 'all' || result !== 'all';
  const clearFilters = () => {
    setSurface('all');
    setTier('all');
    setSource('all');
    setResult('all');
  };

  const checksCategories = checksShadow.evidenceAvailable
    ? checksShadow.categories.length === 0
      ? 'None'
      : checksShadow.categories.map((category) => titleCaseWords(category)).join(', ')
    : 'Unavailable';
  const checksFailClosed = !checksShadow.evidenceAvailable
    ? 'Unavailable'
    : checksShadow.runtimeState === 'rollback_pending'
      ? 'Rollback pending'
      : checksShadow.safetySuspensionPending
        ? 'Safety suspension pending'
        : checksShadow.sanitationRequired
          ? 'Sanitation required'
          : 'Clear';
  const issueCategories = issueShadow.evidenceAvailable
    ? issueShadow.categories.length === 0
      ? 'None'
      : issueShadow.categories.map((category) => titleCaseWords(category)).join(', ')
    : 'Unavailable';
  const issueFailClosed = !issueShadow.evidenceAvailable
    ? 'Unavailable'
    : issueShadow.runtimeState === 'rollback_pending'
      ? 'Rollback pending'
      : issueShadow.runtimeState === 'suspending'
        ? 'Suspending'
        : issueShadow.runtimeState === 'suspended'
          ? 'Suspended'
          : issueShadow.safetySuspensionPending
            ? 'Safety suspension pending'
            : issueShadow.sanitationRequired
              ? 'Sanitation required'
              : 'Clear';
  const checksSanitation = checksShadow.evidenceAvailable
    ? checksShadow.sanitationRequired
      ? 'Required'
      : checksShadow.recoverySanitized
        ? 'Applied'
        : 'Not needed'
    : 'Unavailable';
  const issueSanitation = issueShadow.evidenceAvailable
    ? issueShadow.sanitationRequired
      ? 'Required'
      : 'Not needed'
    : 'Unavailable';

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="platform-data-overview-heading">
        <h2 id="platform-data-overview-heading" className="mb-3 font-semibold text-body-ui text-default">
          Overview
        </h2>
        <div className="grid gap-3 @3xl:grid-cols-4">
          <section className="rounded-medium border border-muted bg-muted/20 p-4">
            <h3 className="mb-3 font-medium text-body-small text-muted">Platform data</h3>
            <dl className="grid gap-2">
              <HealthRowGroup label="Platform store enabled" value={snapshot.overview.platformStoreEnabled ? 'Yes' : 'No'} />
              <HealthRowGroup label="Legacy cache flag" value={snapshot.overview.legacyPlatformCacheEnabled ? 'Enabled' : 'Off'} />
              <HealthRowGroup label="Local detail reads" value={snapshot.overview.capabilities.detailSnapshots ? 'Supported' : 'Unavailable'} />
              <HealthRowGroup label="Local summary reads" value={snapshot.overview.capabilities.summaryReads ? 'Supported' : 'Unavailable'} />
              <HealthRowGroup
                label="Background sync / Alive"
                value={`${snapshot.overview.capabilities.backgroundSync ? 'Supported' : 'Unavailable'} / ${snapshot.overview.capabilities.aliveRefresh ? 'Supported' : 'Unavailable'}`}
              />
              <HealthRowGroup label="Mutation outbox" value={snapshot.overview.capabilities.mutationOutbox ? 'Supported' : 'Unavailable'} />
              <HealthRowGroup label="Snapshot sampled" value={formatShortDateTime(snapshot.sampledAt)} selectable />
            </dl>
          </section>
          <section className="rounded-medium border border-muted bg-muted/20 p-4">
            <h3 className="mb-3 font-medium text-body-small text-muted">Platform store database</h3>
            <dl className="grid gap-2">
              <HealthRowGroup label="Availability" value={database.available ? 'Available' : 'Unavailable'} />
              <HealthRowGroup label="Size" value={database.available ? formatByteSize(database.sizeBytes) : 'Unknown'} />
              <HealthRowGroup
                label="Hit rate"
                value={
                  database.available && database.queryCount > 0
                    ? `${Math.round((database.hitCount / database.queryCount) * 100)}%`
                    : 'Unknown'
                }
              />
            </dl>
          </section>
          <section className="rounded-medium border border-muted bg-muted/20 p-4">
            <h3 className="mb-3 font-medium text-body-small text-muted">Mutation queue</h3>
            <dl className="grid gap-2">
              <HealthRowGroup label="Pending" value={mutations.pending} />
              <HealthRowGroup label="In flight" value={mutations.inFlight} />
              <HealthRowGroup label="Failed / conflicted" value={`${mutations.failed} / ${mutations.conflicted}`} />
            </dl>
          </section>
          <section className="rounded-medium border border-muted bg-muted/20 p-4">
            <h3 className="mb-3 font-medium text-body-small text-muted">Checks Shadow</h3>
            <dl className="grid gap-2">
              <HealthRowGroup
                label="Runtime / authority"
                value={`${titleCaseWords(checksShadow.runtimeState)} / ${checksShadow.authorityState ? titleCaseWords(checksShadow.authorityState) : 'Unavailable'}`}
              />
              <HealthRowGroup
                label={checksShadow.evidenceAvailable ? `Recent evidence (limit ${checksShadow.outcomeLimit})` : 'Recent evidence'}
                value={checksShadow.evidenceAvailable ? checksShadow.sampledOutcomeCount : 'Unavailable'}
              />
              <HealthRowGroup
                label="Matches / mismatches"
                value={checksShadow.evidenceAvailable ? `${checksShadow.sampledOutcomes.matches} / ${checksShadow.sampledOutcomes.mismatches}` : 'Unavailable'}
              />
              <HealthRowGroup label="Skipped" value={checksShadow.evidenceAvailable ? checksShadow.sampledOutcomes.skipped : 'Unavailable'} />
              <HealthRowGroup
                label="Fenced / rejected"
                value={checksShadow.evidenceAvailable ? `${checksShadow.sampledOutcomes.fenced} / ${checksShadow.sampledOutcomes.rejected}` : 'Unavailable'}
              />
              <HealthRowGroup label="Operational errors" value={checksShadow.evidenceAvailable ? checksShadow.sampledOutcomes.operationalErrors : 'Unavailable'} />
              <HealthRowGroup label="Fail-closed state" value={checksFailClosed} />
              <HealthRowGroup label="Recovery sanitation" value={checksSanitation} />
              <HealthRowGroup label="Categories" value={checksCategories} selectable />
            </dl>
          </section>
          <section className="rounded-medium border border-muted bg-muted/20 p-4">
            <h3 className="mb-3 font-medium text-body-small text-muted">Issue Shadow</h3>
            <dl className="grid gap-2">
              <HealthRowGroup
                label="Runtime / authority"
                value={`${titleCaseWords(issueShadow.runtimeState)} / ${issueShadow.authorityState ? titleCaseWords(issueShadow.authorityState) : 'Unavailable'}`}
              />
              <HealthRowGroup
                label={issueShadow.evidenceAvailable ? `Recent evidence (limit ${issueShadow.outcomeLimit})` : 'Recent evidence'}
                value={issueShadow.evidenceAvailable ? issueShadow.sampledOutcomeCount : 'Unavailable'}
              />
              <HealthRowGroup
                label="Matches / mismatches"
                value={issueShadow.evidenceAvailable ? `${issueShadow.sampledOutcomes.matches} / ${issueShadow.sampledOutcomes.mismatches}` : 'Unavailable'}
              />
              <HealthRowGroup label="Excluded" value={issueShadow.evidenceAvailable ? issueShadow.sampledOutcomes.excluded : 'Unavailable'} />
              <HealthRowGroup label="Fenced" value={issueShadow.evidenceAvailable ? issueShadow.sampledOutcomes.fenced : 'Unavailable'} />
              <HealthRowGroup label="Operational errors" value={issueShadow.evidenceAvailable ? issueShadow.sampledOutcomes.operationalErrors : 'Unavailable'} />
              <HealthRowGroup label="Fail-closed state" value={issueFailClosed} />
              <HealthRowGroup
                label="Durable suspension marker"
                value={issueShadow.evidenceAvailable ? (issueShadow.safetySuspensionPending ? 'Pending' : 'Clear') : 'Unavailable'}
              />
              <HealthRowGroup label="Recovery sanitation" value={issueSanitation} />
              <HealthRowGroup label="Categories" value={issueCategories} selectable />
            </dl>
          </section>
        </div>
        <div className="mt-3 rounded-medium border border-muted bg-default p-3">
          <dl className="grid gap-2">
            <HealthRowGroup label="Database path" value={database.filePath || 'Unavailable'} selectable />
            <HealthRowGroup
              label="Queries / hits / misses"
              value={`${database.queryCount} / ${database.hitCount} / ${database.missCount}`}
            />
            <HealthRowGroup
              label="Recovery"
              value={
                database.recoveredFromBackup
                  ? 'Recovered from backup'
                  : database.unexpectedFreshInstall
                    ? 'Unexpected fresh database'
                    : 'Healthy'
              }
            />
          </dl>
          {database.error ? (
            <p className="mt-3 break-words text-body-small text-danger" data-selectable="true">
              {database.error}
            </p>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="platform-data-sync-scopes-heading">
        <div className="mb-3">
          <h2 id="platform-data-sync-scopes-heading" className="font-semibold text-body-ui text-default">
            Sync scopes
          </h2>
          <p className="mt-1 text-body-small text-muted">Local coverage and refresh state by account, repository, and item kind.</p>
        </div>
        <SyncScopesTable scopes={snapshot.syncScopes} />
      </section>

      <section aria-labelledby="platform-data-events-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="platform-data-events-heading" className="font-semibold text-body-ui text-default">
              Recent reads and prefetches
            </h2>
          </div>
          <UiButton size="small" variant="invisible" onClick={onClearRecent}>
            Clear recent diagnostics
          </UiButton>
        </div>
        <div className="mt-3 grid gap-2 @md:grid-cols-2 @3xl:grid-cols-4">
          <FilterSelect label="Source" value={source} onChange={setSource} options={SOURCE_OPTIONS} />
          <FilterSelect label="Cache tier" value={tier} onChange={setTier} options={TIER_OPTIONS} />
          <FilterSelect label="Result" value={result} onChange={setResult} options={RESULT_OPTIONS} />
          <FilterSelect label="Surface" value={surface} onChange={setSurface} options={SURFACE_OPTIONS} />
        </div>
        {hasFilters ? (
          <UiButton size="small" variant="invisible" className="mt-2" onClick={clearFilters}>
            Clear event filters
          </UiButton>
        ) : null}
        <div className="mt-3">
          {filteredEvents.length === 0 ? (
            <div className="rounded-medium border border-muted p-4">
              <p className="text-body-small text-muted">
                {hasFilters
                  ? 'No platform data events match these filters.'
                  : 'No platform data reads or prefetches have been recorded yet.'}
              </p>
              {hasFilters ? (
                <UiButton size="small" variant="invisible" className="mt-2" onClick={clearFilters}>
                  Show all events
                </UiButton>
              ) : null}
            </div>
          ) : (
            <EventsTable events={filteredEvents} />
          )}
        </div>
      </section>

      <ItemInspector
        snapshot={snapshot}
        onInspect={onInspect}
        onArmChecksCanary={onArmChecksCanary}
        canaryAnnouncement={canaryAnnouncement}
        canaryRequestStatus={canaryRequestStatus}
      />
    </div>
  );
}

export function PlatformDataDiagnosticsView() {
  const { snapshot, refresh, inspect, clearRecent, armChecksCanary } = usePlatformDataDiagnostics({ enabled: true });
  const [copied, setCopied] = useState(false);
  const [canaryAnnouncement, setCanaryAnnouncement] = useState<string | null>(null);
  const [canaryRequestStatus, setCanaryRequestStatus] = useState<'idle' | 'pending' | 'unconfirmed'>('idle');

  const handleCopy = async () => {
    if (snapshot === null) return;
    const ok = await copyTextToClipboard(JSON.stringify(snapshot, null, 2));
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
      return;
    }
    showToast({
      title: "Couldn't copy platform data diagnostics",
      description: 'Try selecting the diagnostics and copying manually.',
      type: 'error',
    });
  };

  const handleArm = async (item: PlatformDataEventItem) => {
    setCanaryRequestStatus('pending');
    setCanaryAnnouncement('Arming checks canary.');
    try {
      const next = await armChecksCanary(item);
      const canary = next?.itemInspection?.checksCanary;
      setCanaryAnnouncement(canary ? canaryStatusText(canary) : null);
      setCanaryRequestStatus('idle');
    } catch (err) {
      setCanaryAnnouncement(err instanceof Error ? err.message : 'Interaction probe failed.');
      setCanaryRequestStatus('unconfirmed');
    }
  };

  return (
    <div data-testid="platform-data-diagnostics-view" className="flex h-full flex-col overflow-hidden">
      <header
        className="flex h-11 shrink-0 items-center gap-2 pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]"
        aria-label="Platform data diagnostics"
      >
        <h1 className="min-w-0 truncate text-body-medium font-medium text-default">Platform data diagnostics</h1>
        <div className="h-full min-w-0 flex-1" data-tauri-drag-region="deep" />
        <div className="flex items-center gap-2">
          <UiButton
            size="small"
            variant="invisible"
            aria-disabled={snapshot === null || undefined}
            onClick={() => void handleCopy()}
            leadingVisual={copied ? <CheckIcon size={16} className="text-success" /> : <CopyIcon size={16} />}
          >
            Copy snapshot JSON
          </UiButton>
          {snapshot === null ? (
            <span className="sr-only">Wait for platform data diagnostics to load.</span>
          ) : null}
          <IconButton
            icon={<RefreshIcon size={16} />}
            aria-label="Refresh platform data diagnostics"
            onClick={() => void refresh()}
          />
        </div>
      </header>
      <div className="relative min-h-0 flex-1">
        <div
          data-selectable="true"
          className="@container h-full overflow-y-auto px-4 pt-6 pb-16 @2xl:px-6 @2xl:pt-8"
        >
          <div className="mx-auto flex w-full max-w-7xl flex-col">
            <PlatformDataContent
              snapshot={snapshot}
              onArmChecksCanary={(item) => void handleArm(item)}
              onClearRecent={() => void clearRecent()}
              onInspect={(item) => void inspect(item)}
              canaryAnnouncement={canaryAnnouncement}
              canaryRequestStatus={canaryRequestStatus}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default PlatformDataDiagnosticsView;
