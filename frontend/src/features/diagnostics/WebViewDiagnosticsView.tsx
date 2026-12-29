import { useEffect, useRef, useState, type ReactNode } from 'react';

import {
  formatByteSize,
  formatClockTime,
  formatDateTime,
  formatDurationSeconds,
  type WebViewDiagnosticsSnapshot,
} from '@shared/domain/diagnostics';
import { CopyIcon, RefreshIcon, SpinnerIcon } from './icons';
import { IconButton, UiButton, copyValue } from './ui';
import { useWebViewDiagnostics } from './useWebViewDiagnostics';
import { saveDiagnosticsSnapshot } from './diagnosticsSnapshot';

function formatMs(value: number | undefined): string {
  if (value === undefined) return '—';
  return value < 10 ? `${value.toFixed(1)}ms` : `${Math.round(value)}ms`;
}

function formatCount(value: number): string {
  return value.toLocaleString();
}

function ratePerMinute(count: number, durationMs: number): string {
  if (durationMs <= 0) return '0/min';
  return `${((count / durationMs) * 60_000).toFixed(1)}/min`;
}

function formatBytesOrUnavailable(value: number | undefined): string {
  return value === undefined ? 'Not exposed' : formatByteSize(value);
}

function storageSummary(snapshot: WebViewDiagnosticsSnapshot): string {
  const { localStorage, sessionStorage } = snapshot.storage;
  if (!localStorage.available || !sessionStorage.available) return 'Unavailable';
  return formatByteSize(localStorage.estimatedBytes + sessionStorage.estimatedBytes);
}

function Card({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="rounded-medium border border-muted bg-muted/20 p-4">
      <h3 className="mb-3 font-medium text-body-small text-muted">{title}</h3>
      <dl className="grid gap-2">{children}</dl>
    </section>
  );
}

function Metric({ emphasis, label, labelTrailingContent, truncate, value, valueTestId }: {
  emphasis?: boolean;
  label: string;
  labelTrailingContent?: ReactNode;
  truncate?: boolean;
  value: string;
  valueTestId?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="flex shrink-0 items-center gap-1.5 text-body-small text-muted">
        {label}
        {labelTrailingContent}
      </dt>
      <dd
        className={
          emphasis
            ? `min-w-0 text-right text-body-ui font-semibold tabular-nums text-default ${truncate ? 'truncate' : 'break-words'}`
            : `min-w-0 text-right text-body-small tabular-nums text-default ${truncate ? 'truncate' : 'break-words'}`
        }
        title={truncate ? value : undefined}
        data-testid={valueTestId}
      >
        {value}
      </dd>
    </div>
  );
}

function DiagnosticNote({ children }: { children: ReactNode }) {
  return <p className="mt-3 rounded-medium border border-muted bg-muted/20 p-3 text-body-small text-muted">{children}</p>;
}

function SectionTitle({ description, id, title, trailing }: { description?: string; id: string; title: string; trailing?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 id={id} className="font-semibold text-body-ui text-default">
          {title}
        </h2>
        {description ? <p className="mt-1 text-body-small text-muted">{description}</p> : null}
      </div>
      {trailing}
    </div>
  );
}

function LongFramesTable({ frames }: { frames: WebViewDiagnosticsSnapshot['runtime']['frameLoop']['recentLongFrames'] }) {
  if (frames.length === 0) {
    return <p className="mt-3 text-body-small text-muted">No long frames recorded in this observation window.</p>;
  }
  return (
    <div className="mt-3 overflow-x-auto rounded-medium border border-muted">
      <table className="w-full min-w-[420px] border-collapse text-left">
        <thead className="border-b border-subtle-opaque text-body-small font-medium text-muted">
          <tr>
            <th className="px-3 py-2">Recent long frame</th>
            <th className="px-3 py-2 text-right">Gap</th>
          </tr>
        </thead>
        <tbody>
          {frames.map((frame, index) => (
            <tr key={`${frame.recordedAt}-${frame.durationMs}-${index}`} className="border-b border-subtle-opaque text-body-small last:border-b-0">
              <td className="px-3 py-2 text-default">{formatClockTime(frame.recordedAt)}</td>
              <td className="px-3 py-2 text-right tabular-nums text-default">{formatMs(frame.durationMs)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LongTasksTable({ tasks }: { tasks: WebViewDiagnosticsSnapshot['runtime']['longTasks']['recent'] }) {
  if (tasks.length === 0) {
    return <p className="mt-3 text-body-small text-muted">No long tasks recorded in this observation window.</p>;
  }
  return (
    <div className="mt-3 overflow-x-auto rounded-medium border border-muted">
      <table className="w-full min-w-[520px] border-collapse text-left">
        <thead className="border-b border-subtle-opaque text-body-small font-medium text-muted">
          <tr>
            <th className="px-3 py-2">Recent long task</th>
            <th className="px-3 py-2">Name</th>
            <th className="px-3 py-2 text-right">Duration</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task, index) => (
            <tr key={`${task.recordedAt}-${task.durationMs}-${index}`} className="border-b border-subtle-opaque text-body-small last:border-b-0">
              <td className="px-3 py-2 text-default">{formatClockTime(task.recordedAt)}</td>
              <td className="px-3 py-2 font-mono text-muted">{task.name}</td>
              <td className="px-3 py-2 text-right tabular-nums text-default">{formatMs(task.durationMs)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MessageTable({ title, entries }: { title: string; entries: Array<{ type: string; count: number; estimatedBytes: number }> }) {
  return (
    <section className="rounded-medium border border-muted">
      <h3 className="border-b border-muted px-3 py-2 font-medium text-body-small text-muted">{title}</h3>
      {entries.length === 0 ? (
        <p className="px-3 py-4 text-body-small text-muted">No entries yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[320px] border-collapse text-left">
            <thead className="border-b border-subtle-opaque text-caption font-medium text-muted">
              <tr>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2 text-right">Count</th>
                <th className="px-3 py-2 text-right">Bytes</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.type} className="border-b border-subtle-opaque text-body-small last:border-b-0">
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-muted" title={entry.type}>
                    {entry.type}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-default">{formatCount(entry.count)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-default">
                    {entry.estimatedBytes > 0 ? formatByteSize(entry.estimatedBytes) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function TranscriptV2Card({ transcript }: { transcript: NonNullable<WebViewDiagnosticsSnapshot['transcriptV2']> }) {
  return (
    <Card title="Transcript V2">
      <Metric label="Sessions (shown)" value={`${formatCount(transcript.sessions)} (${formatCount(transcript.shown)})`} />
      <Metric label="Items" value={formatCount(transcript.items)} />
      <Metric label="Text chars" value={formatCount(transcript.textChars)} />
      <Metric label="Tool detail" value={`${formatByteSize(transcript.detailBytes)} · ${formatCount(transcript.detailEntries)} entries`} />
      <Metric
        label="History not installed"
        value={`${formatByteSize(transcript.notInstalled.bytes)} · ${formatCount(transcript.notInstalled.pages)} pages`}
      />
      <Metric label="Other raw events" value={formatCount(transcript.heldEvents)} />
      <Metric
        label="Views (kept)"
        value={`${formatCount(transcript.views.attached + transcript.views.kept)} (${formatCount(transcript.views.kept)}) · ${formatCount(transcript.views.blocks)} blocks`}
      />
      {transcript.views.behind > 0 ? <Metric label="Views on a replaced open" value={formatCount(transcript.views.behind)} /> : null}
    </Card>
  );
}

function WebViewContent({
  onReset,
  onRunInteractionProbe,
  snapshot,
}: {
  onReset: () => void;
  onRunInteractionProbe: () => void;
  snapshot: WebViewDiagnosticsSnapshot | null;
}) {
  if (snapshot === null) {
    return <p className="text-body-ui text-muted">Loading WebView snapshot...</p>;
  }

  const { appState, activity, environment, runtime } = snapshot;
  const frame = runtime.frameLoop;
  const longTasks = runtime.longTasks;
  const observationMs = snapshot.appUptimeMs;
  const probeRunning = runtime.interactionProbe.state === 'running';
  const probeValue =
    runtime.interactionProbe.state === 'done'
      ? formatMs(runtime.lastLatencyMs)
      : runtime.interactionProbe.state === 'failed'
        ? 'Interaction probe failed.'
        : runtime.interactionProbe.state === 'running'
          ? 'Interaction probe is running.'
          : 'idle';
  const longFrameRate = ratePerMinute(frame.longFrameCount, observationMs);
  const maxEventLoopLag = formatMs(frame.maxEventLoopLagMs);
  const storageWarnings = [
    snapshot.storage.localStorage.error ? `localStorage: ${snapshot.storage.localStorage.error}` : null,
    snapshot.storage.sessionStorage.error ? `sessionStorage: ${snapshot.storage.sessionStorage.error}` : null,
  ].filter((item): item is string => item !== null);

  const probeAnnouncement = (() => {
    if (runtime.interactionProbe.state === 'done') {
      return snapshot.runtime.lastLatencyMs !== undefined
        ? `Interaction probe finished in ${formatMs(snapshot.runtime.lastLatencyMs)}.`
        : 'Interaction probe finished.';
    }
    if (runtime.interactionProbe.state === 'failed') {
      const error = snapshot.runtime.interactionProbe.error;
      return error ? `Interaction probe failed: ${error}` : 'Interaction probe failed.';
    }
    return null;
  })();

  return (
    <div className="flex flex-col gap-6">
      <span className="sr-only" aria-live="polite">
        {probeAnnouncement ?? ''}
      </span>
      <section aria-labelledby="webview-diagnostics-summary-heading">
        <h2 id="webview-diagnostics-summary-heading" className="sr-only">
          WebView health summary
        </h2>
        <div className="grid gap-3 lg:grid-cols-3">
          <Card title="Responsiveness">
            <Metric label="Max frame gap" value={formatMs(frame.maxFrameGapMs)} emphasis />
            <Metric label="Max event-loop lag" value={maxEventLoopLag} />
            <Metric label="Long frames" value={`${formatCount(frame.longFrameCount)} (${longFrameRate})`} />
          </Card>
          <Card title="Memory">
            <Metric label="JS heap used" value={formatBytesOrUnavailable(snapshot.memory.usedJSHeapSizeBytes)} emphasis={snapshot.memory.usedJSHeapSizeBytes !== undefined} />
            <Metric label="DOM elements" value={formatCount(snapshot.dom.elements)} />
            <Metric label="Storage" value={storageSummary(snapshot)} />
          </Card>
          <Card title="Observation window">
            <Metric label="Duration" value={formatDurationSeconds(Math.round(observationMs / 1000))} emphasis />
            <Metric label="Sampled" value={formatClockTime(snapshot.sampledAt)} />
            <Metric label="Route" value={snapshot.routePath || '/'} truncate />
          </Card>
        </div>
      </section>

      <section aria-labelledby="webview-responsiveness-heading">
        <SectionTitle
          id="webview-responsiveness-heading"
          title="Responsiveness"
          description="Frame gaps and timer drift measured in this WebView while the diagnostics page is open."
          trailing={<UiButton size="small" variant="invisible" onClick={onReset}>Reset window</UiButton>}
        />
        <div className="grid gap-3 md:grid-cols-2">
          <Card title="Frame loop">
            <Metric label="Samples" value={formatCount(frame.frameSampleCount)} />
            <Metric label="Average gap" value={formatMs(frame.averageFrameGapMs)} />
            <Metric label="Last gap" value={formatMs(frame.lastFrameGapMs)} />
            <Metric label="Max gap" value={formatMs(frame.maxFrameGapMs)} />
          </Card>
          <Card title="Event loop and probe">
            <Metric label="Timer samples" value={formatCount(frame.eventLoopSampleCount)} />
            <Metric label="Average lag" value={formatMs(frame.averageEventLoopLagMs)} />
            <Metric label="Long lags" value={formatCount(frame.longEventLoopLagCount)} />
            <Metric
              label="Probe"
              value={probeValue}
              valueTestId="webview-diagnostics-probe-value"
              labelTrailingContent={
                <IconButton
                  icon={probeRunning ? <SpinnerIcon size={14} /> : <RefreshIcon size={14} />}
                  aria-label="Refresh interaction probe"
                  disabled={probeRunning}
                  onClick={onRunInteractionProbe}
                />
              }
            />
          </Card>
        </div>
        {runtime.interactionProbe.error ? (
          <p className="mt-3 text-body-small text-danger">{runtime.interactionProbe.error}</p>
        ) : null}
        <LongFramesTable frames={frame.recentLongFrames} />
      </section>

      <section aria-labelledby="webview-memory-heading">
        <SectionTitle
          id="webview-memory-heading"
          title="Memory and DOM"
          description="Some WebView engines do not expose JS heap APIs; DOM and storage counts are cross-platform proxies."
        />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Card title="Memory">
            <Metric label="Source" value={snapshot.memory.source === 'performance.memory' ? 'performance.memory' : 'Not exposed'} />
            <Metric label="Used" value={formatBytesOrUnavailable(snapshot.memory.usedJSHeapSizeBytes)} />
            <Metric label="Allocated" value={formatBytesOrUnavailable(snapshot.memory.totalJSHeapSizeBytes)} />
            <Metric label="Limit" value={formatBytesOrUnavailable(snapshot.memory.jsHeapSizeLimitBytes)} />
          </Card>
          <Card title="DOM">
            <Metric label="Elements" value={formatCount(snapshot.dom.elements)} />
            <Metric label="Source" value={snapshot.memory.source === 'performance.memory' ? 'performance.memory' : 'Not exposed'} />
            <Metric label="UA memory API" value={snapshot.memory.userAgentSpecificMemorySupported ? 'Exposed' : 'Not exposed'} />
          </Card>
          <Card title="Storage">
            <Metric
              label="LocalStorage"
              value={`${formatByteSize(snapshot.storage.localStorage.estimatedBytes)} · ${formatCount(snapshot.storage.localStorage.keyCount)} keys`}
            />
            <Metric
              label="SessionStorage"
              value={`${formatByteSize(snapshot.storage.sessionStorage.estimatedBytes)} · ${formatCount(snapshot.storage.sessionStorage.keyCount)} keys`}
            />
          </Card>
          <Card title="JS heap">
            <Metric label="Used" value={formatBytesOrUnavailable(snapshot.memory.usedJSHeapSizeBytes)} />
            <Metric label="Limit" value={formatBytesOrUnavailable(snapshot.memory.jsHeapSizeLimitBytes)} />
          </Card>
        </div>
        {snapshot.memory.source !== 'performance.memory' ? (
          <DiagnosticNote>
            JS heap metrics are not exposed by this WebView engine. DOM element counts and storage size are still useful trend proxies.
          </DiagnosticNote>
        ) : null}
        {storageWarnings.length > 0 ? (
          <div className="mt-3 rounded-medium border border-danger-muted bg-danger-muted p-3 text-body-small text-danger">
            {storageWarnings.join(' · ')}
          </div>
        ) : null}
      </section>

      <section aria-labelledby="webview-state-heading">
        <SectionTitle
          id="webview-state-heading"
          title="App state footprint"
          description="Cardinality and text-size proxies sampled directly from zustand stores."
        />
        <div className="grid gap-3 md:grid-cols-3">
          <Card title="Workspaces and sessions">
            <Metric label="Workspaces" value={formatCount(appState.workspaces)} />
            <Metric label="Workspace summaries" value={formatCount(appState.workspaceSummaries)} />
            <Metric label="Sessions" value={formatCount(appState.sessions)} />
            <Metric label="Background tasks" value={formatCount(appState.backgroundTasks)} />
          </Card>
          <Card title="Conversation model">
            <Metric label="Conversation sessions" value={formatCount(appState.conversationSessions)} />
            <Metric label="Messages" value={formatCount(appState.conversationMessages)} />
            <Metric label="Tool calls" value={formatCount(appState.conversationToolCalls)} />
            <Metric
              label="Content chars"
              value={
                appState.conversationContentCharsTruncated
                  ? `>= ${formatCount(appState.conversationContentChars)}`
                  : formatCount(appState.conversationContentChars)
              }
              labelTrailingContent={
                appState.conversationContentCharsTruncated ? (
                  <span title="Content size is capped to the first 1,000 messages per snapshot.">!</span>
                ) : undefined
              }
            />
            <Metric label="Visible rows" value={formatCount(appState.conversationVisibleRows)} />
            <Metric label="Queued messages" value={formatCount(appState.queuedOptimisticMessages)} />
          </Card>
          {snapshot.transcriptV2 ? <TranscriptV2Card transcript={snapshot.transcriptV2} /> : null}
          <Card title="Subscriptions and workspace view">
            <Metric label="Pending permissions" value={formatCount(appState.pendingPermissions)} />
            <Metric label="Widget slots / canvases" value={`${formatCount(appState.widgetSlots)} / ${formatCount(appState.canvases)}`} />
            <Metric label="Resource subscriptions" value={formatCount(activity.resourceSubscriptions.activeSubscriptionCount)} />
            <Metric label="Workspace changes" value={formatCount(activity.workspaceChanges.totalSubscribedCount)} />
            <Metric label="Workspace view" value={`${formatCount(activity.workspaceView.renderedCount)} rendered / ${formatCount(activity.workspaceView.mountedCount)} mounted`} />
            <Metric label="Inactive workspace views" value={formatCount(activity.workspaceView.inactiveRenderedCount)} />
            <Metric
              label="Workspace view DOM"
              value={`${formatCount(activity.workspaceView.activeDomElementCount)} / ${formatCount(activity.workspaceView.inactiveDomElementCount)}`}
            />
            <Metric label="Session channels" value={`${formatCount(activity.sessionEventChannels.activeSubscriptionCount)} / ${formatCount(activity.sessionEventChannels.pendingSubscriptionCount)}`} />
            <Metric
              label="Channel acks"
              value={`${formatCount(activity.sessionEventChannels.acks.inFlightCount)} in flight, max ${formatMs(activity.sessionEventChannels.acks.maxDurationMs)}`}
            />
          </Card>
        </div>
      </section>

      <section aria-labelledby="webview-long-tasks-heading">
        <SectionTitle
          id="webview-long-tasks-heading"
          title="Long tasks"
          description="Browser PerformanceObserver long-task entries, when the WebView engine exposes them."
        />
        <div className="grid gap-3 md:grid-cols-2">
          <Card title="Long tasks">
            <Metric label="Support" value={longTasks.supported ? 'Exposed' : 'Not exposed'} />
            <Metric label="Count" value={longTasks.supported ? formatCount(longTasks.count) : '—'} />
            <Metric label="Max duration" value={longTasks.supported ? formatMs(longTasks.maxDurationMs) : '—'} />
          </Card>
          <Card title="Rate">
            <Metric label="Total duration" value={longTasks.supported ? formatMs(longTasks.totalDurationMs) : '—'} emphasis={longTasks.supported && longTasks.totalDurationMs > 0} />
            <Metric
              label="Count"
              value={longTasks.supported ? `${formatCount(longTasks.count)} (${ratePerMinute(longTasks.count, observationMs)})` : '—'}
            />
            <Metric label="Error" value={longTasks.error ?? (longTasks.supported ? 'None' : 'Unsupported')} truncate />
          </Card>
        </div>
        {longTasks.supported ? <LongTasksTable tasks={longTasks.recent} /> : <DiagnosticNote>None</DiagnosticNote>}
      </section>

      <section aria-labelledby="webview-websocket-heading">
        <SectionTitle id="webview-websocket-heading" title="WebSocket" description="Messages received and sent by the WebSocket transport." />
        <div className="grid gap-3 lg:grid-cols-3">
          <Card title="Estimated bytes">
            <Metric label="Received" value={formatCount(runtime.webSocket.receivedCount)} emphasis={runtime.webSocket.receivedCount > 0} />
            <Metric label="Received size" value={formatByteSize(runtime.webSocket.receivedEstimatedBytes)} />
            <Metric label="Callbacks" value={formatCount(runtime.webSocket.callbacks)} />
          </Card>
          <MessageTable title="Top received messages" entries={runtime.webSocket.topReceivedMessages} />
          <MessageTable title="Top sent messages" entries={runtime.webSocket.topSentMessages} />
        </div>
      </section>

      <section aria-labelledby="webview-environment-heading">
        <h2 id="webview-environment-heading" className="mb-1 font-semibold text-body-ui text-default">
          Environment
        </h2>
        <div className="mt-3 grid gap-3 lg:grid-cols-3">
          <Card title="Window">
            <Metric label="App uptime" value={formatDurationSeconds(Math.floor(snapshot.appUptimeMs / 1000))} />
            <Metric label="Visibility" value={`${snapshot.visibilityState}${snapshot.focused ? ' · focused' : ' · not focused'}`} />
            <Metric label="Viewport" value={`${snapshot.viewport.width} × ${snapshot.viewport.height} @ ${snapshot.viewport.devicePixelRatio}x`} />
          </Card>
          <Card title="Started">
            <Metric label="Started" value={formatDateTime(new Date(Date.now() - snapshot.appUptimeMs))} />
            <Metric label="Language" value={environment.language ?? 'Unknown'} />
            <Metric label="Hardware concurrency" value={environment.hardwareConcurrency !== undefined ? String(environment.hardwareConcurrency) : 'Unknown'} />
          </Card>
          <Card title="User agent">
            <Metric label="User agent" value={environment.userAgent || 'Unknown'} truncate />
            <Metric label="Route" value={snapshot.routePath || '/'} truncate />
          </Card>
        </div>
      </section>
    </div>
  );
}

export function WebViewDiagnosticsView() {
  const { snapshot, refresh, reset, runInteractionProbe } = useWebViewDiagnostics({ enabled: true });
  const [saving, setSaving] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const copyTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const handleCopy = async () => {
    if (snapshot === null) return;
    const ok = await copyValue(JSON.stringify(snapshot, null, 2), undefined, 'Could not copy WebView diagnostics to clipboard.');
    if (ok) {
      setCopySuccess(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopySuccess(false), 1200);
    }
  };

  const handleSave = async () => {
    if (snapshot === null || saving) return;
    setSaving(true);
    await saveDiagnosticsSnapshot('webview', JSON.stringify(snapshot, null, 2));
    setSaving(false);
  };

  return (
    <div data-testid="webview-diagnostics-view" className="flex h-full flex-col overflow-hidden">
      <header
        className="flex h-11 shrink-0 items-center gap-2 pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]"
        aria-label="WebView diagnostics"
      >
        <h1 className="min-w-0 truncate text-body-medium font-medium text-default">WebView diagnostics</h1>
        <div className="h-full min-w-0 flex-1" data-tauri-drag-region="deep" />
        <div className="flex items-center gap-2">
          <UiButton
            size="small"
            variant="invisible"
            onClick={() => void handleCopy()}
            leadingVisual={<CopyIcon size={16} />}
          >
            Copy snapshot JSON
          </UiButton>
          <UiButton
            size="small"
            variant="invisible"
            disabled={snapshot === null || saving}
            title={snapshot === null ? 'Wait for WebView diagnostics to load' : saving ? 'Saving WebView diagnostics' : undefined}
            aria-busy={saving || undefined}
            onClick={() => void handleSave()}
            leadingVisual={saving ? <SpinnerIcon size={16} /> : <CopyIcon size={16} />}
          >
            Save snapshot JSON
          </UiButton>
          <IconButton icon={<RefreshIcon size={16} />} aria-label="Refresh WebView diagnostics" onClick={refresh} />
        </div>
      </header>
      <div className="relative min-h-0 flex-1">
        <div data-selectable="true" className="h-full overflow-y-auto px-6 pt-8 pb-16">
          <div className="mx-auto flex w-full max-w-6xl flex-col">
            <WebViewContent snapshot={snapshot} onReset={reset} onRunInteractionProbe={runInteractionProbe} />
          </div>
        </div>
      </div>
      {copySuccess ? <span className="sr-only">Copied WebView diagnostics to clipboard.</span> : null}
    </div>
  );
}

export default WebViewDiagnosticsView;
