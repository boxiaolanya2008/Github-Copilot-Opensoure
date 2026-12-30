import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronRightIcon, TerminalIcon } from './icons';
import { capitalizeFirst, formatTimestamp } from './format';
import type { ToolCardProps } from './types';

const TRIGGER_CLASS =
  'flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const CD_PREFIX_RE = /^cd\s+(?:"(~?\/[^"]*)"|'(~?\/[^']*)'|(~?\/\S+))\s*&&\s*/s;
const SHELL_COMPLETED_RE = /\n?<(?:shellId: \S+ completed with exit code (\d+)|exited with exit code (\d+))>\s*$/i;
const DETACHED_RE = /\n?<command started in detached background with shellId: \S+>\s*$/i;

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
    if (error) return { output: '', exitCode, error };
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

function previewCommand(command: string): string {
  const trimmed = command.trim();
  if (!trimmed) return '';
  return trimmed.replace(CD_PREFIX_RE, '').replace(/[\r\n]+/g, ' ').trim();
}

function elapsedLabel(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  if (minutes < 60) return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem ? `${hours}h ${rem}m` : `${hours}h`;
}

function formatDurationMs(ms: number): string {
  return elapsedLabel(ms / 1000);
}

function formatBytes(count: number): string {
  if (count < 1024) return `${count} B`;
  return `${(count / 1024).toFixed(1)} KB`;
}

const ANSI_COLOR_CLASSES: Record<number, string> = {
  30: 'text-disabled',
  31: 'text-danger',
  32: 'text-success',
  33: 'text-attention',
  34: 'text-accent',
  35: 'text-accent',
  36: 'text-accent',
  37: 'text-default',
  90: 'text-disabled',
  91: 'text-danger',
  92: 'text-success',
  93: 'text-attention',
  94: 'text-accent',
  95: 'text-accent',
  96: 'text-accent',
  97: 'text-default',
};

function renderAnsi(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /\u001b\[([0-9;?]*)([A-Za-z])/g;
  let color: string | undefined;
  let bold = false;
  let dim = false;
  let italic = false;
  let underline = false;
  let lastIndex = 0;
  let key = 0;

  const push = (value: string) => {
    if (!value) return;
    const classes: string[] = [];
    if (color) classes.push(color);
    if (bold) classes.push('font-bold');
    if (dim) classes.push('opacity-70');
    if (italic) classes.push('italic');
    if (underline) classes.push('underline');
    nodes.push(
      classes.length > 0 ? (
        <span key={key++} className={classes.join(' ')}>
          {value}
        </span>
      ) : (
        value
      ),
    );
  };

  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    push(text.slice(lastIndex, match.index));
    lastIndex = match.index + match[0].length;
    if (match[2] !== 'm') continue;
    const codes = match[1].split(';').map((part) => {
      const parsed = Number.parseInt(part, 10);
      return Number.isFinite(parsed) ? parsed : 0;
    });
    if (codes.length === 0) codes.push(0);
    for (const code of codes) {
      if (code === 0) {
        color = undefined;
        bold = false;
        dim = false;
        italic = false;
        underline = false;
      } else if (code === 1) bold = true;
      else if (code === 2) dim = true;
      else if (code === 3) italic = true;
      else if (code === 4) underline = true;
      else if (code === 22) {
        bold = false;
        dim = false;
      } else if (code === 23) italic = false;
      else if (code === 24) underline = false;
      else if (code === 39) color = undefined;
      else if (ANSI_COLOR_CLASSES[code]) color = ANSI_COLOR_CLASSES[code];
    }
  }
  push(text.slice(lastIndex));
  return nodes;
}

type BashStatus = 'running' | 'failed' | 'stopped' | 'completed';

function statusOf(message: ToolCardProps['message'], exitCode: number | undefined): BashStatus {
  const status = message.status;
  if (status === 'running' || status === 'streaming') return 'running';
  if (status === 'cancelled' || status === 'interrupted') return 'stopped';
  if (status === 'failed' || status === 'error' || message.success === false) return 'failed';
  if (exitCode !== undefined && exitCode !== 0 && message.success !== true) return 'failed';
  return 'completed';
}

function StatusBadge({ status, exitCode }: { status: BashStatus; exitCode: number | undefined }) {
  if (status === 'running') {
    return (
      <span
        data-testid="tool-call-status"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent-muted px-2 py-0.5 text-caption font-medium text-accent"
      >
        <svg className="size-3 shrink-0 animate-spin" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
          <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        Running
      </span>
    );
  }
  if (status === 'failed') {
    const label = exitCode !== undefined && exitCode !== 0 ? `Failed · exit ${exitCode}` : 'Failed';
    return (
      <span
        data-testid="tool-call-status"
        className="inline-flex shrink-0 items-center rounded-full bg-danger-muted px-2 py-0.5 text-caption font-medium text-danger"
      >
        {label}
      </span>
    );
  }
  if (status === 'stopped') {
    return (
      <span
        data-testid="tool-call-status"
        className="inline-flex shrink-0 items-center rounded-full bg-attention-muted px-2 py-0.5 text-caption font-medium text-attention"
      >
        Stopped
      </span>
    );
  }
  return (
    <span
      data-testid="tool-call-status"
      className="inline-flex shrink-0 items-center rounded-full bg-success-muted px-2 py-0.5 text-caption font-medium text-success"
    >
      Completed
    </span>
  );
}

export function BashTool({ message, className }: ToolCardProps) {
  const { command, cwd, description } = useMemo(() => parseArguments(message), [message]);
  const parsedResult = useMemo(() => extractResult(message.result), [message.result]);
  const exitCode =
    parsedResult.exitCode ??
    (() => {
      const raw = typeof message.result === 'string' ? message.result : '';
      const marker = raw.match(SHELL_COMPLETED_RE);
      const code = marker?.[1] ?? marker?.[2];
      return code !== undefined ? Number(code) : undefined;
    })();
  const rawOutput = parsedResult.output || (statusOf(message, exitCode) === 'failed' ? parsedResult.error : '');
  const output = stripTrailingMarkers(rawOutput);
  const hasOutput = output.length > 0;
  const detached = DETACHED_RE.test(rawOutput);
  const status = statusOf(message, exitCode);
  const running = status === 'running';
  const failed = status === 'failed';

  const [open, setOpen] = useState(running || failed);
  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running || open) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running, open]);

  const outputRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!running || !open || !hasOutput) return;
    const element = outputRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [running, open, hasOutput, output]);

  const label = description ? capitalizeFirst(description) : 'Bash';
  const preview = previewCommand(command);
  const startedAt = message.startedAt ?? message.createdAt;
  const startMs = startedAt ? Date.parse(startedAt) : Number.NaN;
  const endMs = message.completedAt ? Date.parse(message.completedAt) : Number.NaN;
  const elapsedSeconds = running && Number.isFinite(startMs) ? Math.max(0, (now - startMs) / 1000) : null;
  const elapsedText = elapsedSeconds !== null && elapsedSeconds >= 1 ? elapsedLabel(elapsedSeconds) : '';

  const emptyMessage = running
    ? 'Running…'
    : detached
      ? exitCode !== undefined
        ? `Process exited with code ${exitCode}`
        : 'Started in background'
      : 'No output';

  const metaItems: { label: string; value: string }[] = [];
  if (startedAt) metaItems.push({ label: 'Started', value: formatTimestamp(startedAt) });
  if (cwd) metaItems.push({ label: 'Working directory', value: cwd });
  const durationMs =
    typeof message.durationMs === 'number' && Number.isFinite(message.durationMs) && message.durationMs >= 0
      ? message.durationMs
      : Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
        ? endMs - startMs
        : null;
  if (durationMs !== null) metaItems.push({ label: 'Duration', value: formatDurationMs(durationMs) });
  if (hasOutput) metaItems.push({ label: 'Output', value: formatBytes(new TextEncoder().encode(output).length) });

  const announce = preview ? `${label}: ${preview}` : label;

  return (
    <div className={`flex justify-start ${className ?? ''}`} data-testid="tool-call-row">
      <div className="w-full min-w-0" style={{ marginBottom: 8 }}>
        <div data-testid="bash-tool-call" data-a11y-chat-announcement="cli-command" className="min-w-0">
          <button
            type="button"
            data-disclosure-row-button=""
            aria-expanded={open}
            aria-label={announce}
            onClick={() => setOpen((value) => !value)}
            className={TRIGGER_CLASS}
          >
            <span className="shrink-0 text-muted">
              <TerminalIcon size={14} className="shrink-0" />
            </span>
            <span className="flex h-[1lh] min-w-0 items-baseline gap-2">
              <span className={`min-w-0 truncate ${running ? 'animate-pulse' : ''}`}>{label}</span>
              {!open && preview ? (
                <span className="min-w-0 max-w-[250px] truncate font-mono text-code-inline text-disabled">{preview}</span>
              ) : null}
              {elapsedText ? (
                <>
                  <span className="shrink-0 text-disabled">·</span>
                  <span className="shrink-0 text-disabled">{elapsedText}</span>
                </>
              ) : null}
            </span>
            <span className="ml-auto flex shrink-0 items-center gap-2">
              <StatusBadge status={status} exitCode={exitCode} />
              <ChevronRightIcon size={12} className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
            </span>
          </button>
          {open ? (
            <div className="mt-1 w-full overflow-hidden rounded-medium border border-muted bg-default">
              <div className="px-3 py-2" data-selectable="true">
                <pre className="whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-default">
                  <span className="select-none text-muted">$ </span>
                  {command || '(no command provided)'}
                </pre>
              </div>
              <div className="border-t border-muted" data-testid="tool-call-output">
                {hasOutput ? (
                  <div className="relative w-full">
                    <div
                      ref={outputRef}
                      data-selectable="true"
                      className="h-auto max-h-44 overflow-auto px-3 py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                    >
                      <pre
                        className={`min-w-0 whitespace-pre-wrap break-all font-mono text-code-block leading-code-block ${
                          failed ? 'text-danger' : 'text-muted'
                        }`}
                      >
                        {renderAnsi(output)}
                      </pre>
                    </div>
                  </div>
                ) : (
                  <div className="px-3 py-2 text-body-ui leading-body-ui text-muted" data-testid="tool-call-empty-output">
                    {emptyMessage}
                  </div>
                )}
              </div>
              {metaItems.length > 0 ? (
                <dl
                  data-testid="tool-call-meta"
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
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default BashTool;
