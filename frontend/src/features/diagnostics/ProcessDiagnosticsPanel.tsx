import { Fragment, useState, type ReactNode } from 'react';
import {
  formatByteSize,
  formatDateTime,
  formatPercent,
  type CliProcessRecord,
  type PlatformCacheDebugInfo,
  type ProcessDiagnosticsSnapshot,
  type ProcessResourceSummary,
  type UntrackedProcessTree,
} from '@shared/domain/diagnostics';
import { DiagnosticsSummaryCard } from './DiagnosticsSummaryCard';
import { ChevronDownIcon, ChevronRightIcon } from './icons';
import { UiButton, cx } from './ui';
import { useProcessDiagnostics } from './diagnosticsHooks';

export { useProcessDiagnostics };

function StatRow({ label, value, emphasis }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-body-small text-muted">{label}</dt>
      <dd className={emphasis ? 'text-body-ui font-semibold tabular-nums text-default' : 'text-body-small tabular-nums text-default'}>{value}</dd>
    </div>
  );
}

function StatGroup({ children }: { children: ReactNode }) {
  return <dl className="grid gap-1.5">{children}</dl>;
}

function MemoryMeter({ label, used, total }: { label: string; used: number; total: number }) {
  const value = total > 0 ? Math.min(100, (used / total) * 100) : 0;
  return (
    <div className="grid gap-1">
      <StatRow label={label} value={`${formatByteSize(used)} / ${formatByteSize(total)}`} />
      <div className="h-1 overflow-hidden rounded-full bg-neutral-muted" aria-hidden="true">
        <div className="h-full rounded-full bg-accent" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

const LIFECYCLE_BADGE: Record<string, { label: string; className: string }> = {
  warm: { label: 'Warm', className: 'border-success-muted text-success' },
  stopping: { label: 'Stopping', className: 'border-attention-muted text-attention' },
  failed: { label: 'Failed', className: 'border-danger-muted text-danger' },
  exited: { label: 'Exited', className: 'border-muted text-muted' },
};

export function processLifecycleBadge(state: CliProcessRecord['lifecycleState']): { label: string; className: string } {
  if (!state) return { label: 'Not observed', className: 'border-muted text-muted' };
  return LIFECYCLE_BADGE[state] ?? { label: 'Not observed', className: 'border-muted text-muted' };
}

function truncateMiddle(text: string, max = 60): string {
  return text.length <= max ? text : `…${text.slice(-(max - 1))}`;
}

function formatNice(value: number | undefined): string {
  return value === undefined ? '—' : String(value);
}

function formatOptionalResource(summary: ProcessResourceSummary | undefined, key: keyof ProcessResourceSummary, kind: 'percent' | 'bytes' | 'count'): string {
  if (!summary) return '—';
  const value = summary[key];
  if (kind === 'percent') return formatPercent(value);
  if (kind === 'bytes') return formatByteSize(value);
  return String(value);
}

function processKey(process: CliProcessRecord, index: number): string {
  return `${process.role}-${process.cwd}-${process.pid ?? `none`}-${index}`;
}

function ProcessDetails({ process }: { process: CliProcessRecord }) {
  const extension = process.appExtension;
  return (
    <tr className="border-b border-subtle-opaque bg-muted">
      <td colSpan={13} className="px-3 pt-0 pb-3">
        <div className="grid gap-3 lg:grid-cols-2">
          {extension ? (
            <div className="grid gap-2 rounded-medium border border-muted bg-default p-3 text-body-small">
              <div className="flex justify-between gap-4">
                <span className="text-muted">Package</span>
                <span className="break-all font-mono">{extension.package}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted">Activation</span>
                <span>{extension.activation ?? '—'}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted">Generation</span>
                <span>{extension.generation ?? '—'}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted">Activation status</span>
                <span>{extension.status ?? '—'}</span>
              </div>
            </div>
          ) : null}
          {process.sessionIds.length > 0 ? (
            <div className="overflow-hidden rounded-medium border border-muted bg-default">
              <table className="w-full border-collapse text-left">
                <thead className="border-b border-subtle-opaque text-body-small font-medium text-muted">
                  <tr>
                    <th className="px-3 py-2">Session</th>
                    <th className="px-3 py-2">ID</th>
                  </tr>
                </thead>
                <tbody>
                  {process.sessionIds.map((sessionId) => (
                    <tr key={sessionId} className="border-b border-subtle-opaque text-body-small last:border-b-0">
                      <td className="px-3 py-2 text-default">Session</td>
                      <td className="break-all px-3 py-2 font-mono text-muted">{sessionId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {process.topProcesses.length > 0 ? (
            <div className="overflow-hidden rounded-medium border border-muted bg-default lg:col-span-2">
              <table className="w-full border-collapse text-left">
                <thead className="border-b border-subtle-opaque text-body-small font-medium text-muted">
                  <tr>
                    <th className="px-3 py-2">Process</th>
                    <th className="px-3 py-2 text-right">PID</th>
                    <th className="px-3 py-2 text-right">Nice</th>
                    <th className="px-3 py-2 text-right">CPU</th>
                    <th className="px-3 py-2 text-right">Memory</th>
                    <th className="px-3 py-2 text-right">Virtual</th>
                    <th className="px-3 py-2 text-right">Procs</th>
                  </tr>
                </thead>
                <tbody>
                  {process.topProcesses.map((item) => (
                    <tr key={`${item.name}-${item.pid}`} className="border-b border-subtle-opaque text-body-small last:border-b-0">
                      <td className="px-3 py-2 text-default">{item.name}</td>
                      <td className="px-3 py-2 text-right font-mono text-muted">{item.pid}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted">{formatNice(item.niceness)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-default">{formatPercent(item.resourceSummary.cpuPercent)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-default">{formatByteSize(item.resourceSummary.memoryBytes)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted">{formatByteSize(item.resourceSummary.virtualMemoryBytes)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted">{item.resourceSummary.treeProcessCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {process.refMismatch ? (
            <p className="text-body-small font-medium text-danger lg:col-span-2">
              {`⚠ Possible leaked ref: ref_count=${process.refCount} but only ${process.sessionIds.length} session(s) found`}
            </p>
          ) : null}
        </div>
      </td>
    </tr>
  );
}

function TrackedProcessesTable({ snapshot }: { snapshot: ProcessDiagnosticsSnapshot }) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const toggle = (key: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  return (
    <div className="overflow-x-auto rounded-medium border border-muted">
      <table className="w-full min-w-[1120px] border-collapse text-left">
        <thead className="border-b border-subtle-opaque bg-muted text-body-small font-medium text-muted">
          <tr>
            <th className="py-2 pl-3 pr-2 text-body-small font-medium">Details</th>
            <th className="px-3 py-2">Role</th>
            <th className="px-3 py-2">State</th>
            <th className="px-3 py-2">CWD</th>
            <th className="px-3 py-2 text-right">PID</th>
            <th className="px-3 py-2 text-right">Nice</th>
            <th className="px-3 py-2 text-right">CPU</th>
            <th className="px-3 py-2 text-right">Memory</th>
            <th className="px-3 py-2 text-right">Virtual</th>
            <th className="px-3 py-2 text-right">Procs</th>
            <th className="px-3 py-2 text-right">Refs</th>
            <th className="px-3 py-2">Config</th>
            <th className="px-3 py-2 text-right">Uptime</th>
          </tr>
        </thead>
        <tbody>
          {snapshot.processes.map((process, index) => {
            const key = processKey(process, index);
            const open = expanded.has(key);
            const hasDetails = process.sessionIds.length > 0 || process.topProcesses.length > 0 || Boolean(process.appExtension);
            const badge = processLifecycleBadge(process.lifecycleState);
            return (
              <Fragment key={key}>
                <tr className="border-b border-subtle-opaque text-body-small last:border-b-0">
                  <td className="px-3 py-1.5">
                    {hasDetails ? (
                      <button
                        type="button"
                        aria-label={open ? 'Collapse process details' : 'Expand process details'}
                        aria-expanded={open}
                        onClick={() => toggle(key)}
                        className="inline-flex items-center rounded-small text-muted hover:text-default"
                      >
                        {open ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
                      </button>
                    ) : null}
                  </td>
                  <td className="px-3 py-1.5 text-default">{process.role}</td>
                  <td className="px-3 py-1.5">
                    <span className={cx('rounded-full border px-2 py-0.5', badge.className)}>{badge.label}</span>
                  </td>
                  <td className="px-3 py-1.5 font-mono text-muted" title={process.cwd}>
                    {truncateMiddle(process.cwd)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-muted">{process.pid ?? '—'}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted">{formatNice(process.niceness)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-default">
                    {formatOptionalResource(process.resourceSummary, 'cpuPercent', 'percent')}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-default">
                    {formatOptionalResource(process.resourceSummary, 'memoryBytes', 'bytes')}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted">
                    {formatOptionalResource(process.resourceSummary, 'virtualMemoryBytes', 'bytes')}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted">
                    {process.resourceSummary ? String(process.resourceSummary.treeProcessCount) : '—'}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted">{process.appExtension ? '—' : process.refCount}</td>
                  <td className="px-3 py-2 text-muted">{process.configDiscovered ? 'Yes' : 'No'}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted">
                    {process.uptimeMs !== undefined ? `${Math.round(process.uptimeMs / 1000)}s` : '—'}
                  </td>
                </tr>
                {open ? <ProcessDetails process={process} /> : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function LifecycleEventsTable({ events }: { events: ProcessDiagnosticsSnapshot['recentCliLifecycleEvents'] }) {
  if (events.length === 0) return null;
  return (
    <section aria-labelledby="cli-lifecycle-events-heading" className="rounded-medium border border-muted bg-muted/40 p-3">
      <h2 id="cli-lifecycle-events-heading" className="mb-2 font-semibold text-body-ui text-default">
        Recent CLI lifecycle events
      </h2>
      <div data-selectable="true" className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left">
          <thead className="border-b border-subtle-opaque text-body-small font-medium text-muted">
            <tr>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">CWD</th>
              <th className="px-3 py-2 text-right">PID</th>
              <th className="px-3 py-2">State</th>
              <th className="px-3 py-2">Reason</th>
              <th className="px-3 py-2">Started</th>
              <th className="px-3 py-2 text-right">Duration</th>
              <th className="px-3 py-2">Resolved</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event, index) => (
              <tr key={`${event.role}-${event.pid ?? index}`} className="border-b border-subtle-opaque text-body-small last:border-b-0">
                <td className="px-3 py-2 text-default">{event.role}</td>
                <td className="whitespace-nowrap px-3 py-2 font-mono text-muted">{event.cwd}</td>
                <td className="px-3 py-2 text-right font-mono text-muted">{event.pid ?? 'Not available'}</td>
                <td className="px-3 py-2 text-muted">{event.pid ? 'Tracked' : 'Untracked'}</td>
                <td className="px-3 py-2 text-muted">{event.reason}</td>
                <td className="px-3 py-2 text-muted">{formatDateTime(event.startedAt)}</td>
                <td className="px-3 py-2 text-right tabular-nums text-muted">
                  {event.durationMs !== undefined ? `${Math.round(event.durationMs / 1000)}s` : '—'}
                </td>
                <td className="px-3 py-2 text-muted">{event.resolvedAt ? formatDateTime(event.resolvedAt) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function UntrackedRootsTable({ roots }: { roots: UntrackedProcessTree[] }) {
  if (roots.length === 0) return null;
  return (
    <section aria-labelledby="untracked-process-roots-heading" className="rounded-medium border border-muted bg-muted/40 p-3">
      <h2 id="untracked-process-roots-heading" className="mb-2 font-semibold text-body-ui text-default">
        Untracked app-owned roots
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead className="border-b border-subtle-opaque text-body-small font-medium text-muted">
            <tr>
              <th className="px-3 py-2">Root</th>
              <th className="px-3 py-2 text-right">PID</th>
              <th className="px-3 py-2 text-right">Nice</th>
              <th className="px-3 py-2 text-right">CPU</th>
              <th className="px-3 py-2 text-right">Memory</th>
              <th className="px-3 py-2 text-right">Virtual</th>
              <th className="px-3 py-2 text-right">Procs</th>
            </tr>
          </thead>
          <tbody>
            {roots.map((tree) => (
              <tr key={tree.root.pid} className="border-b border-subtle-opaque text-body-small last:border-b-0">
                <td className="px-3 py-2 text-default">{tree.root.name}</td>
                <td className="px-3 py-2 text-right font-mono text-muted">{tree.root.pid}</td>
                <td className="px-3 py-2 text-right tabular-nums text-muted">{formatNice(tree.root.niceness)}</td>
                <td className="px-3 py-2 text-right tabular-nums text-default">{formatPercent(tree.resourceSummary.cpuPercent)}</td>
                <td className="px-3 py-2 text-right tabular-nums text-default">{formatByteSize(tree.resourceSummary.memoryBytes)}</td>
                <td className="px-3 py-2 text-right tabular-nums text-muted">{formatByteSize(tree.resourceSummary.virtualMemoryBytes)}</td>
                <td className="px-3 py-2 text-right tabular-nums text-muted">{tree.resourceSummary.treeProcessCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function PlatformCacheSection({ cache, onClearCache }: { cache: PlatformCacheDebugInfo; onClearCache?: () => void }) {
  const hitRatio =
    !cache.error && cache.queryCount > 0
      ? `${Math.round((cache.hitCount / cache.queryCount) * 100)}% hit / ${Math.round((cache.missCount / cache.queryCount) * 100)}% miss`
      : cache.error
        ? 'Unknown'
        : '—';
  const recovery = cache.error
    ? 'Unknown'
    : cache.recoveredFromBackup
      ? 'Recovered from backup'
      : cache.unexpectedFreshInstall
        ? 'Unexpected fresh database'
        : 'Healthy';
  return (
    <section aria-labelledby="platform-cache-heading" className="rounded-medium border border-muted bg-muted/40 p-3">
      <div className="mb-3 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="platform-cache-heading" className="font-semibold text-body-ui text-default">
            Platform cache
          </h2>
          <p className="mt-1 break-all text-body-small text-muted" data-selectable="true">
            {cache.databaseFilePath}
          </p>
        </div>
        <UiButton variant="danger" size="small" onClick={() => onClearCache?.()}>
          Clear cache
        </UiButton>
      </div>
      {cache.error ? (
        <p className="mb-3 text-body-small text-danger" data-selectable="true" role="status">
          {cache.error}
        </p>
      ) : null}
      <dl className="mb-3 grid max-w-sm gap-2">
        <StatRow label="Total database size" value={cache.error ? 'Unknown' : formatByteSize(cache.databaseSizeBytes)} />
        <StatRow label="Cache queries" value={cache.error ? 'Unknown' : cache.queryCount.toLocaleString()} emphasis />
        <StatRow label="Hit / miss ratio" value={hitRatio} />
        <StatRow
          label="Pending / failed / conflicted mutations"
          value={
            cache.error
              ? 'Unknown'
              : `${cache.pendingMutationCount.toLocaleString()} / ${cache.failedMutationCount.toLocaleString()} / ${cache.conflictedMutationCount.toLocaleString()}`
          }
        />
        <StatRow label="Succeeded mutations" value={cache.error ? 'Unknown' : cache.succeededMutationCount.toLocaleString()} />
        <StatRow label="Recovery" value={recovery} />
      </dl>
      {cache.error ? null : cache.tables.length === 0 ? (
        <p className="text-body-ui text-muted">No platform cache table statistics available.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-left">
            <thead className="border-b border-subtle-opaque text-body-small font-medium text-muted">
              <tr>
                <th className="px-3 py-2">Table</th>
                <th className="px-3 py-2 text-right">Records</th>
                <th className="px-3 py-2 text-right">Size</th>
              </tr>
            </thead>
            <tbody>
              {cache.tables.map((table) => (
                <tr key={table.name} className="border-b border-subtle-opaque text-body-small last:border-b-0">
                  <td className="px-3 py-2 font-mono text-default">{table.name}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-default">{table.recordCount}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-default">{formatByteSize(table.sizeBytes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export interface ProcessDiagnosticsPanelProps {
  snapshot: ProcessDiagnosticsSnapshot | null;
  onClearPlatformCache?: () => void;
}

export function ProcessDiagnosticsPanel({ snapshot, onClearPlatformCache }: ProcessDiagnosticsPanelProps) {
  if (snapshot === null) {
    return <p className="text-body-ui text-muted">Loading CLI process snapshot...</p>;
  }
  const untrackedCount = snapshot.untrackedProcessTrees.length;
  const findings = snapshot.findings ?? [];
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="process-diagnostics-summary-heading">
        <h2 id="process-diagnostics-summary-heading" className="sr-only">
          Resource summary
        </h2>
        <div className="grid gap-3 md:grid-cols-3">
          <DiagnosticsSummaryCard title="App-owned pressure">
            <StatRow label="CPU" value={formatPercent(snapshot.totalAppOwnedCpuPercent)} emphasis />
            <StatRow label="Memory" value={formatByteSize(snapshot.totalAppOwnedMemoryBytes)} />
            <StatRow label="Virtual memory" value={formatByteSize(snapshot.totalAppOwnedVirtualMemoryBytes)} />
          </DiagnosticsSummaryCard>
          <DiagnosticsSummaryCard title="Process coverage">
            <StatRow label="Tracked CLI" value={String(snapshot.totalCount)} emphasis />
            <StatRow label="App-owned processes" value={String(snapshot.appOwnedProcessCount)} />
            <StatRow label="Untracked roots" value={String(untrackedCount)} />
            <StatRow label="App PID" value={String(snapshot.appPid)} />
            <StatRow label="System processes" value={String(snapshot.processCount)} />
          </DiagnosticsSummaryCard>
          <DiagnosticsSummaryCard title="System snapshot">
            <StatGroup>
              <MemoryMeter label="Memory used" used={snapshot.usedMemoryBytes} total={snapshot.totalMemoryBytes} />
              <MemoryMeter label="Swap used" used={snapshot.usedSwapBytes} total={snapshot.totalSwapBytes} />
              <StatRow label="Sampled" value={formatDateTime(snapshot.sampledAt)} />
            </StatGroup>
          </DiagnosticsSummaryCard>
        </div>
      </section>

      <section aria-labelledby="process-diagnostics-findings-heading" className="rounded-medium border border-muted bg-muted/30 p-4">
        <h2 id="process-diagnostics-findings-heading" className="font-semibold text-body-ui text-default">
          Diagnostic findings
        </h2>
        {findings.length > 0 ? (
          <ul className="mt-2 space-y-1 text-body-small text-default">
            {findings.map((finding) => (
              <li key={finding}>{finding}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-body-small text-muted">No obvious process issues detected in this snapshot.</p>
        )}
      </section>

      <section aria-labelledby="tracked-cli-processes-heading">
        <h2 id="tracked-cli-processes-heading" className="mb-3 font-semibold text-body-ui text-default">
          Tracked CLI processes
        </h2>
        {snapshot.processes.length === 0 ? (
          <p className="text-body-ui text-muted">No active CLI processes.</p>
        ) : (
          <TrackedProcessesTable snapshot={snapshot} />
        )}
      </section>

      <LifecycleEventsTable events={snapshot.recentCliLifecycleEvents} />
      <UntrackedRootsTable roots={snapshot.untrackedProcessTrees} />
      {snapshot.platformCache ? (
        <PlatformCacheSection cache={snapshot.platformCache} onClearCache={onClearPlatformCache} />
      ) : null}
    </div>
  );
}

export default ProcessDiagnosticsPanel;
