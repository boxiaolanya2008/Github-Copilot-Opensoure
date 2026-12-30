import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Dialog } from '../../components/ui/Dialog';
import { TerminalIcon } from './icons';
import { useClipboard } from './useClipboard';
import type { ToolCardProps } from './types';

const TRIGGER_CLASS =
  'group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

const CD_PREFIX_RE = /^cd\s+(?:"(~?\/[^"]*)"|'(~?\/[^']*)'|(~?\/\S+))\s*&&\s*/s;
const SHELL_COMPLETED_RE = /\n?<(?:shellId: \S+ completed with exit code (\d+)|exited with exit code (\d+))>\s*$/i;
const DETACHED_RE = /\n?<command started in detached background with shellId: \S+>\s*$/i;
const DETACHED_CAPTURE_RE = /\n?<command started in detached background with shellId: (\S+)>\s*$/i;
const URL_RE = /https?:\/\/[^\s<>"'`]+/g;

const COLLAPSE_DURATION_MS = 200;
const OUTPUT_CLAMP = { maxChars: 1200, maxLines: 18 };

interface BashArguments {
  command: string;
  cwd: string;
  description: string;
}

interface BashResult {
  output: string;
  exitCode?: number;
  error: string;
}

function parseObject(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function readString(record: Record<string, unknown> | null, keys: string[]): string {
  if (!record) return '';
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value;
  }
  return '';
}

function parseArguments(message: ToolCardProps['message']): BashArguments {
  const args = parseObject(message.arguments) ?? parseObject(message.content);
  const command = readString(args, ['command', 'cmd', 'script']);
  const fallbackCommand =
    !args && !command && typeof message.content === 'string' && !message.content.trim().startsWith('{')
      ? message.content
      : '';
  return {
    command: (command || fallbackCommand).trim(),
    cwd: readString(args, ['cwd', 'working_directory', 'workingDirectory', 'workdir', 'directory']).trim(),
    description: readString(args, ['description', 'title']).trim(),
  };
}

function readExitCode(record: Record<string, unknown>): number | undefined {
  for (const key of ['exitCode', 'exit_code', 'exitcode']) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return Number(value.trim());
  }
  return undefined;
}

function combineChunks(chunks: unknown): string {
  if (!Array.isArray(chunks)) return '';
  let text = '';
  let previousStream: string | undefined;
  for (const chunk of chunks) {
    if (!chunk || typeof chunk !== 'object') continue;
    const record = chunk as Record<string, unknown>;
    const stream = typeof record.stream === 'string' ? record.stream : undefined;
    const content = typeof record.content === 'string' ? record.content : '';
    if (stream && stream !== previousStream) {
      if (text && !text.endsWith('\n')) text += '\n';
      text += `[${stream}] `;
    } else if (!stream && previousStream) {
      if (text && !text.endsWith('\n')) text += '\n';
      text += '[output] ';
    }
    text += content;
    previousStream = stream;
  }
  return text;
}

function extractResult(result: unknown, depth = 0): BashResult {
  if (result === null || result === undefined) return { output: '', error: '' };
  if (typeof result === 'string') return { output: result, error: '' };
  if (typeof result === 'number' || typeof result === 'boolean') return { output: String(result), error: '' };
  if (typeof result === 'object' && !Array.isArray(result) && depth < 2) {
    const record = result as Record<string, unknown>;
    const error = typeof record.error === 'string' ? record.error : '';
    const exitCode = readExitCode(record);
    const stdout = typeof record.stdout === 'string' ? record.stdout : '';
    const stderr = typeof record.stderr === 'string' ? record.stderr : '';
    if (stdout || stderr) {
      let output = stdout;
      if (stderr) {
        if (output && !output.endsWith('\n')) output += '\n';
        output += `[stderr] ${stderr}`;
      }
      return { output, exitCode, error };
    }
    if (Array.isArray(record.outputChunks)) {
      const combined = combineChunks(record.outputChunks);
      if (combined) return { output: combined, exitCode, error };
    }
    for (const key of ['output', 'content', 'text']) {
      if (typeof record[key] === 'string') {
        return { output: record[key] as string, exitCode, error };
      }
    }
    if (record.result !== undefined) {
      const nested = extractResult(record.result, depth + 1);
      return {
        output: nested.output,
        exitCode: exitCode ?? nested.exitCode,
        error: error || nested.error,
      };
    }
    return { output: '', exitCode, error };
  }
  try {
    return { output: JSON.stringify(result, null, 2), error: '' };
  } catch {
    return { output: '', error: '' };
  }
}

function stripTrailingMarkers(text: string): string {
  return text.replace(SHELL_COMPLETED_RE, '').replace(DETACHED_RE, '').trim();
}

function detachedShellId(text: string): string | undefined {
  return text.match(DETACHED_CAPTURE_RE)?.[1];
}

function previewCommand(command: string): string {
  const trimmed = command.trim();
  if (!trimmed) return '';
  return trimmed.replace(CD_PREFIX_RE, '').replace(/[\r\n]+/g, ' ').trim();
}

function hasOutputText(text: string): boolean {
  return text.trim().length > 0;
}

function clampOutput(text: string, limits: { maxChars: number; maxLines: number }): { text: string; isClamped: boolean } {
  let next = text;
  let isClamped = false;
  const lines = next.split('\n');
  if (lines.length > limits.maxLines) {
    next = lines.slice(0, limits.maxLines).join('\n');
    isClamped = true;
  }
  if (next.length > limits.maxChars) {
    next = next.slice(0, limits.maxChars);
    isClamped = true;
  }
  return { text: next, isClamped };
}

function parseTime(value: string | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function formatElapsed(startedAt: string | undefined, now: number): string {
  const start = startedAt ? new Date(startedAt).getTime() : Number.NaN;
  if (!Number.isFinite(start)) return '0s';
  const elapsed = now - start;
  if (elapsed < 0) return '0s';
  const seconds = Math.floor(elapsed / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function formatRunDuration(ms: number): string {
  const rounded = Math.round(ms);
  if (rounded < 1000) return `${rounded}ms`;
  if (rounded < 60000) {
    const tenths = Math.round(rounded / 100);
    return tenths >= 600 ? '1m 0s' : `${(tenths / 10).toFixed(1)}s`;
  }
  const seconds = Math.round(rounded / 1000);
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

const STARTED_DATE_FORMAT = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const STARTED_TIME_FORMAT = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' });

function formatStartedAt(value: string | undefined): string {
  const date = value ? new Date(value) : new Date(Number.NaN);
  if (Number.isNaN(date.getTime())) return 'Invalid Date';
  const local = new Date(0);
  local.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  local.setUTCHours(date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
  return `${STARTED_DATE_FORMAT.format(local)} · ${STARTED_TIME_FORMAT.format(local)}`;
}

function formatBytes(count: number): string {
  if (count < 1024) return `${count} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = count / 1024;
  let index = 0;
  while (index < units.length - 1 && Number(value.toFixed(1)) >= 1024) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(1)} ${units[index]}`;
}

function renderLinkedText(text: string): ReactNode {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  URL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = URL_RE.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const href = match[0];
    nodes.push(
      <a
        key={`url-${key++}`}
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        className="text-accent hover:underline cursor-pointer break-all"
      >
        {href}
      </a>,
    );
    lastIndex = match.index + href.length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

type BashStatus = 'running' | 'failed' | 'stopped' | 'completed';

function statusOf(message: ToolCardProps['message'], exitCode: number | undefined): BashStatus {
  const status = message.status;
  if (status === 'running' || status === 'streaming') return 'running';
  if (status === 'cancelled' || status === 'interrupted') return 'stopped';
  if (status === 'failed' || status === 'error' || message.success === false || message.isError === true) return 'failed';
  if (exitCode !== undefined && exitCode !== 0 && message.success !== true) return 'failed';
  return 'completed';
}

function ShimmerLabel({ text, className }: { text: string; className?: string }) {
  const spread = Math.max(24, Math.round(text.length * 2));
  const style = {
    '--text-shimmer-duration': '2s',
    '--text-shimmer-time-scale': '0.65',
    '--text-shimmer-spread': `${spread}px`,
  } as CSSProperties;
  return (
    <span data-text-shimmer="" className={className} style={style}>
      {text}
      <span className="text-shimmer-overlay" aria-hidden="true">
        <span className="text-shimmer-overlay-text" data-text={text} />
      </span>
    </span>
  );
}

function useElapsedLabel(startedAt: string | undefined, enabled: boolean): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [enabled]);
  return enabled ? formatElapsed(startedAt, now) : null;
}

function CollapsiblePanel({ open, children }: { open: boolean; children: ReactNode }) {
  const [mounted, setMounted] = useState(open);
  const [expanded, setExpanded] = useState(open);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const frame = window.requestAnimationFrame(() => setExpanded(true));
      return () => window.cancelAnimationFrame(frame);
    }
    setExpanded(false);
    const timer = window.setTimeout(() => setMounted(false), COLLAPSE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!open && !mounted) return null;

  const padded = open && expanded ? '-mx-1 -mb-1 px-1 pb-1 pt-1' : '';
  return (
    <div
      className="grid transition-[grid-template-rows] ease-[cubic-bezier(0.32,0.72,0,1)]"
      style={{ gridTemplateRows: open && expanded ? '1fr' : '0fr', transitionDuration: `${COLLAPSE_DURATION_MS}ms` }}
    >
      <div
        aria-hidden={open ? undefined : true}
        data-collapsible-panel-clip-state={open ? 'open' : 'closed'}
        className={`min-h-0 overflow-hidden ${padded}`.trim()}
        {...(!open ? ({ inert: '' } as Record<string, string>) : {})}
      >
        {mounted ? children : null}
      </div>
    </div>
  );
}

export function BashTool({ message, className }: ToolCardProps) {
  const { command, cwd, description } = useMemo(() => parseArguments(message), [message]);
  const parsedResult = useMemo(() => extractResult(message.result), [message.result]);
  const exitCode =
    parsedResult.exitCode ??
    message.exitCode ??
    (() => {
      const raw = typeof message.result === 'string' ? message.result : '';
      const marker = raw.match(SHELL_COMPLETED_RE);
      const code = marker?.[1] ?? marker?.[2];
      return code !== undefined ? Number(code) : undefined;
    })();

  const status = statusOf(message, exitCode);
  const running = status === 'running';
  const failed = status === 'failed';

  const resultText = failed ? parsedResult.error || parsedResult.output : parsedResult.output || parsedResult.error;
  const rawMarkerText = typeof message.result === 'string' ? message.result : resultText;
  const detached = DETACHED_RE.test(rawMarkerText) || detachedShellId(rawMarkerText) !== undefined;
  const rawOutput = stripTrailingMarkers(resultText);
  const hasOutput = hasOutputText(rawOutput);
  const clampState = useMemo(() => clampOutput(rawOutput, OUTPUT_CLAMP), [rawOutput]);
  const showRawButton = clampState.isClamped;

  const [expanded, setExpanded] = useState(false);
  const [rawOpen, setRawOpen] = useState(false);
  const { copy, copied } = useClipboard();

  const label = description ? description.charAt(0).toUpperCase() + description.slice(1) : 'Bash';
  const preview = previewCommand(command);
  const startedAt = message.startedAt ?? message.createdAt;
  const elapsed = useElapsedLabel(startedAt, running && !expanded);
  const announce = preview ? `${label}: ${preview}` : label;

  const emptyMessage = running
    ? 'Running…'
    : detached
      ? exitCode !== undefined
        ? `Process exited with code ${exitCode}`
        : 'Started in background'
      : 'No output';

  const metaItems: { label: string; value: string }[] = [];
  const startedMs = parseTime(startedAt);
  if (startedMs !== null) metaItems.push({ label: 'Started', value: formatStartedAt(startedAt) });
  const completedMs = parseTime(message.completedAt);
  const isFinished = !running;
  if (isFinished && startedMs !== null && completedMs !== null && completedMs >= startedMs) {
    metaItems.push({ label: 'Duration', value: formatRunDuration(completedMs - startedMs) });
  } else if (
    isFinished &&
    typeof message.durationMs === 'number' &&
    Number.isFinite(message.durationMs) &&
    message.durationMs >= 0
  ) {
    metaItems.push({ label: 'Duration', value: formatRunDuration(message.durationMs) });
  }
  if (cwd) metaItems.push({ label: 'Working directory', value: cwd });
  if (hasOutput) metaItems.push({ label: 'Output', value: formatBytes(new TextEncoder().encode(rawOutput).length) });
  if (exitCode !== undefined && (failed || exitCode !== 0)) metaItems.push({ label: 'Exit code', value: String(exitCode) });

  const body = (
    <div className="w-full overflow-hidden rounded-medium border border-muted bg-default">
      <div className="px-3 py-2" data-selectable="true">
        <pre className="whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-default">
          <span className="select-none text-muted">$ </span>
          {command || '(no command provided)'}
        </pre>
      </div>
      <div className="border-t border-muted" data-testid="tool-call-output">
        {hasOutput ? (
          <div className="relative w-full">
            {showRawButton ? (
              <div className="absolute top-2 right-3 z-10 flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Raw command output"
                  title="Raw command output"
                  onClick={() => setRawOpen(true)}
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-small text-muted hover:bg-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                >
                  <TerminalIcon size={12} />
                </button>
              </div>
            ) : null}
            <div
              data-selectable="true"
              className={`h-auto max-h-44 overflow-auto py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default px-3 ${
                showRawButton ? 'pr-24' : ''
              }`}
            >
              <pre
                className={`min-w-0 whitespace-pre-wrap break-all font-mono text-code-block leading-code-block ${
                  failed ? 'text-danger' : 'text-muted'
                }`}
              >
                {renderLinkedText(clampState.text)}
              </pre>
            </div>
          </div>
        ) : (
          <div className="px-3 py-2 text-body-ui leading-body-ui text-muted">{emptyMessage}</div>
        )}
      </div>
      {metaItems.length > 0 ? (
        <dl
          data-testid="tool-call-meta"
          data-agent-transcript-ancillary=""
          className="flex flex-wrap gap-x-4 gap-y-1 border-t border-muted px-3 py-2 text-body-small text-muted"
        >
          {metaItems.map((item) => (
            <div key={item.label} className="flex min-w-0 items-baseline gap-1">
              <dt className="shrink-0 text-muted">{item.label}</dt>
              <dd className="min-w-0 break-words text-default">{item.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );

  return (
    <div className={`flex justify-start ${className ?? ''}`} data-testid="tool-call-row">
      <div className="w-full min-w-0" style={{ marginBottom: 8 }}>
        <div data-testid="bash-tool-call" data-a11y-chat-announcement="cli-command" className="min-w-0">
          <button
            type="button"
            data-disclosure-row-button=""
            aria-expanded={expanded}
            aria-label={announce}
            onClick={() => setExpanded((value) => !value)}
            className={TRIGGER_CLASS}
            {...(expanded ? ({ 'data-panel-open': '' } as Record<string, string>) : {})}
          >
            <span className="inline-flex size-3.5 shrink-0 items-center justify-center text-muted">
              <TerminalIcon size={12} />
            </span>
            <span className="flex h-[1lh] min-w-0 items-baseline gap-2">
              {running ? (
                <ShimmerLabel text={label} className="min-w-0 truncate" />
              ) : (
                <span className="min-w-0 truncate">{label}</span>
              )}
              {!expanded && preview ? (
                <span className="min-w-0 max-w-[250px] truncate font-mono text-code-inline text-disabled">{preview}</span>
              ) : null}
              {elapsed ? (
                <>
                  <span className="shrink-0 text-disabled">·</span>
                  <span className="shrink-0 text-disabled">{elapsed}</span>
                </>
              ) : null}
            </span>
          </button>
          <CollapsiblePanel open={expanded}>{body}</CollapsiblePanel>
        </div>
      </div>
      <Dialog
        open={rawOpen}
        onOpenChange={setRawOpen}
        title="Raw command output"
        width="xlarge"
        position="center"
        aria-label="Raw command output"
        footer={
          <div className="flex w-full items-center justify-end gap-2">
            <button
              type="button"
              aria-label="Copy raw output"
              onClick={() => {
                void copy(rawOutput);
              }}
              className="inline-flex h-7 items-center gap-1.5 rounded-medium border border-muted bg-default px-2.5 text-body-small text-default hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        }
      >
        <pre
          data-selectable="true"
          className="max-h-[50vh] overflow-auto whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-default"
        >
          {rawOutput}
        </pre>
      </Dialog>
    </div>
  );
}

export default BashTool;
