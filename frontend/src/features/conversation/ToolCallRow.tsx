import { useEffect, useState } from 'react';
import { renderRegisteredTool } from './toolRegistry';
import { ChevronRightIcon, FileIcon, SearchIcon, TerminalIcon, ToolIcon } from './icons';
import { capitalizeFirst, formatTimestamp, truncateCommand } from './format';

const TRIGGER_CLASS =
  'flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const BASH_TOOLS = new Set(['bash', 'shell', 'terminal', 'command', 'run_command', 'execute', 'powershell', 'cmd']);
const EDIT_TOOLS = new Set(['edit', 'write', 'write_file', 'create_file', 'apply_patch', 'str_replace_editor', 'create']);
const CREATE_TOOLS = new Set(['create', 'write', 'write_file', 'create_file']);
const SEARCH_TOOLS = new Set(['grep', 'search', 'search_files', 'find', 'glob']);
const VIEW_TOOLS = new Set(['view', 'read', 'read_file', 'open_file', 'cat', 'inspect', 'list_dir', 'list_files', 'ls', 'list']);

const OUTPUT_MAX_CHARS = 1200;
const OUTPUT_MAX_LINES = 18;
const BYTE_UNITS = ['KB', 'MB', 'GB', 'TB'];

type ToolVariant = 'bash' | 'edit' | 'search' | 'view' | 'generic';
type StatusKind = 'running' | 'success' | 'error' | 'cancelled';

const VARIANT_TEST_IDS: Record<ToolVariant, string> = {
  bash: 'bash-tool-call',
  edit: 'edit-tool-call',
  search: 'search-tool-call',
  view: 'view-tool-call',
  generic: 'generic-tool-call',
};

export interface ToolCallRowProps {
  id?: string;
  toolName?: string;
  content?: string;
  arguments?: unknown;
  result?: unknown;
  success?: boolean;
  status?: string;
  createdAt?: string;
  label?: string;
  defaultOpen?: boolean;
  durationMs?: number;
  startedAt?: string;
  completedAt?: string;
}

function parseArguments(content: string | undefined, args: unknown): Record<string, unknown> | null {
  if (args && typeof args === 'object' && !Array.isArray(args)) return args as Record<string, unknown>;
  const text = typeof args === 'string' ? args : content;
  if (!text) return null;
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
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
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return '';
}

function baseName(path: string): string {
  const normalized = path.replace(/\\/g, '/');
  const index = normalized.lastIndexOf('/');
  return index === -1 ? normalized : normalized.slice(index + 1) || normalized;
}

function humanizeToolName(toolName: string): string {
  const spaced = toolName.replace(/[_-]+/g, ' ').trim();
  return spaced.length > 0 ? capitalizeFirst(spaced) : '';
}

function summarizeArguments(args: Record<string, unknown> | null): string {
  if (!args) return '';
  const preferred = [
    'title',
    'description',
    'query',
    'url',
    'path',
    'file_path',
    'name',
    'pattern',
    'command',
    'prompt',
    'text',
    'id',
    'target',
  ];
  const readValue = (value: unknown): string => {
    if (typeof value === 'string' && value.trim().length > 0) return truncateCommand(value.trim());
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    return '';
  };
  for (const key of preferred) {
    const value = readValue(args[key]);
    if (value) return value;
  }
  for (const value of Object.values(args)) {
    const text = readValue(value);
    if (text) return text;
  }
  return '';
}

function clampText(value: string): { text: string; isClamped: boolean } {
  if (!value) return { text: '', isClamped: false };
  let text = value;
  let isClamped = false;
  const lines = text.split('\n');
  if (lines.length > OUTPUT_MAX_LINES) {
    text = lines.slice(0, OUTPUT_MAX_LINES).join('\n');
    isClamped = true;
  }
  if (text.length > OUTPUT_MAX_CHARS) {
    text = text.slice(0, OUTPUT_MAX_CHARS);
    isClamped = true;
  }
  return { text, isClamped };
}

function formatToolDuration(ms: number): string {
  const rounded = Math.round(ms);
  if (rounded < 1000) return `${rounded}ms`;
  if (ms < 60000) {
    const tenths = Math.round(ms / 100);
    return tenths >= 600 ? '1m 0s' : `${(tenths / 10).toFixed(1)}s`;
  }
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds >= 3600) return `${Math.floor(totalSeconds / 3600)}h ${Math.floor((totalSeconds % 3600) / 60)}m`;
  return `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s`;
}

function parseMillis(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function resolveDurationMs(
  durationMs: number | undefined,
  startedAt: string | undefined,
  completedAt: string | undefined,
): number | null {
  if (typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs >= 0) return durationMs;
  const start = parseMillis(startedAt);
  const end = parseMillis(completedAt);
  if (start !== null && end !== null && end >= start) return end - start;
  return null;
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  let size = bytes / 1024;
  let unit = 0;
  while (unit < BYTE_UNITS.length - 1 && Number(size.toFixed(1)) >= 1024) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(1)} ${BYTE_UNITS[unit]}`;
}

function byteLength(value: string): number {
  return typeof TextEncoder === 'undefined' ? value.length : new TextEncoder().encode(value).length;
}

interface ResultParts {
  output: string;
  error: string;
}

function extractResult(result: unknown, depth = 0): ResultParts {
  if (result === null || result === undefined) return { output: '', error: '' };
  if (typeof result === 'string') return { output: result, error: '' };
  if (typeof result === 'number' || typeof result === 'boolean') return { output: String(result), error: '' };
  if (typeof result === 'object' && !Array.isArray(result) && depth < 2) {
    const record = result as Record<string, unknown>;
    const error = typeof record.error === 'string' ? record.error : '';
    for (const key of ['output', 'content', 'text']) {
      if (typeof record[key] === 'string' && (record[key] as string).length > 0) {
        return { output: record[key] as string, error };
      }
    }
    if (record.result !== undefined) {
      const nested = extractResult(record.result, depth + 1);
      return { output: nested.output, error: error || nested.error };
    }
    if (error) return { output: '', error };
  }
  try {
    return { output: JSON.stringify(result, null, 2), error: '' };
  } catch {
    return { output: '', error: '' };
  }
}

function variantOf(toolKey: string, labelOverride: string | undefined): ToolVariant {
  if (labelOverride) return 'generic';
  if (BASH_TOOLS.has(toolKey)) return 'bash';
  if (EDIT_TOOLS.has(toolKey)) return 'edit';
  if (SEARCH_TOOLS.has(toolKey)) return 'search';
  if (VIEW_TOOLS.has(toolKey)) return 'view';
  return 'generic';
}

function statusLabelOf(status: string | undefined, success: boolean | undefined, running: boolean): string {
  if (running) return 'Running';
  if (status === 'failed' || status === 'error' || success === false) return 'Failed';
  if (status === 'cancelled' || status === 'interrupted') return 'Cancelled';
  return 'Completed';
}

function statusKindOf(status: string | undefined, success: boolean | undefined, running: boolean): StatusKind {
  if (running) return 'running';
  if (status === 'failed' || status === 'error' || success === false) return 'error';
  if (status === 'cancelled' || status === 'interrupted') return 'cancelled';
  return 'success';
}

function StatusIcon({ kind }: { kind: StatusKind }) {
  if (kind === 'running') {
    return (
      <svg className="size-3 shrink-0 animate-spin" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
        <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'success') {
    return (
      <svg className="size-3 shrink-0 text-success" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === 'error') {
    return (
      <svg className="size-3 shrink-0 text-danger" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M4.5 4.5l7 7m0-7l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  return null;
}

function StatusChip({ label, kind }: { label: string; kind: StatusKind }) {
  const toneClass = kind === 'error' ? 'text-danger' : 'text-muted';
  return (
    <span
      data-testid="tool-call-status"
      className={`inline-flex shrink-0 items-center gap-1 text-caption tabular-nums ${toneClass}`}
    >
      <StatusIcon kind={kind} />
      <span>{label}</span>
    </span>
  );
}

export function ToolCallRow({
  id,
  toolName,
  content,
  arguments: rawArguments,
  result,
  success,
  status,
  createdAt,
  label: labelOverride,
  defaultOpen = false,
  durationMs,
  startedAt,
  completedAt,
}: ToolCallRowProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [showRaw, setShowRaw] = useState(false);
  const running = status === 'running' || status === 'streaming';
  const failed = status === 'failed' || status === 'error' || success === false;
  const statusKind = statusKindOf(status, success, running);

  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  const specialized = renderRegisteredTool({
    id: id ?? toolName ?? 'tool-call',
    role: 'tool',
    kind: 'tool_call',
    content: content ?? '',
    toolName,
    toolCallId: id,
    arguments: rawArguments,
    result,
    success,
    status,
    createdAt,
    durationMs,
    startedAt,
    completedAt,
  });
  if (specialized) return <>{specialized}</>;

  const args = parseArguments(content, rawArguments);
  const toolKey = (toolName ?? '').trim().toLowerCase();
  const command = readString(args, ['command', 'cmd', 'script']);
  const description = readString(args, ['description', 'title']);
  const path = readString(args, ['path', 'file_path', 'filePath', 'file', 'filename']);
  const pattern = readString(args, ['pattern', 'query', 'regex', 'text']);
  const variant = variantOf(toolKey, labelOverride);
  const isCreate = CREATE_TOOLS.has(toolKey);

  const announce = (() => {
    if (variant === 'bash') return 'cli-command';
    if (variant === 'edit') return isCreate ? 'file-create' : 'file-edit';
    if (variant === 'search') return failed ? 'tool-call' : 'code-search';
    if (variant === 'view') return 'file-read';
    return 'tool-call';
  })();

  const icon =
    variant === 'bash' ? (
      <TerminalIcon size={14} className="shrink-0" />
    ) : variant === 'view' || variant === 'edit' ? (
      <FileIcon size={14} className="shrink-0" />
    ) : variant === 'search' ? (
      <SearchIcon size={14} className="shrink-0" />
    ) : (
      <ToolIcon size={14} className="shrink-0" />
    );

  const label = (() => {
    if (labelOverride) return <span className="min-w-0 truncate">{labelOverride}</span>;
    if (variant === 'bash') {
      const title = description ? capitalizeFirst(description) : 'Bash';
      const preview = !open && command ? truncateCommand(command) : '';
      return (
        <span className="flex h-[1lh] min-w-0 items-baseline gap-2">
          <span className="min-w-0 truncate">{title}</span>
          {preview ? (
            <span className="min-w-0 max-w-[250px] truncate font-mono text-code-inline text-disabled">{preview}</span>
          ) : null}
        </span>
      );
    }
    if (variant === 'edit') {
      const target = path || 'unknown file';
      return (
        <span className="min-w-0 truncate">
          {isCreate ? 'Create ' : 'Edit '}
          {baseName(target)}
        </span>
      );
    }
    if (variant === 'search') {
      return (
        <span className="flex min-w-0 items-center gap-1">
          <span className="shrink-0">Searched</span>
          <span className="min-w-0 max-w-[250px] truncate" title={pattern || undefined}>
            {pattern || 'pattern missing'}
          </span>
        </span>
      );
    }
    if (variant === 'view') {
      const target = path || 'unknown file';
      return (
        <span className="min-w-0 truncate" title={target}>
          View {baseName(target)}
        </span>
      );
    }
    const name = humanizeToolName(toolName ?? '') || 'Tool call';
    const summary = running ? '' : summarizeArguments(args);
    return (
      <span className="flex min-w-0 flex-1 items-center gap-1">
        <span className="min-w-0 shrink-0 truncate">{name}</span>
        {summary ? (
          <span className="min-w-0 max-w-[250px] truncate text-body-ui leading-body-ui text-disabled" title={summary}>
            {summary}
          </span>
        ) : null}
      </span>
    );
  })();

  const { output, error } = extractResult(result);
  const errorText = error || (failed && !output ? 'No error details' : '');
  const argsText = args ? JSON.stringify(args, null, 2) : typeof rawArguments === 'string' ? rawArguments : '';
  const emptyResultText = running
    ? 'Running...'
    : failed
      ? 'No error details'
      : variant === 'view'
        ? 'No content'
        : 'No output';
  const statusLabel = statusLabelOf(status, success, running);
  const displayName = toolName?.trim() || 'Tool call';

  const clampedOutput = clampText(output);
  const clampedError = clampText(errorText);
  const outputClamped = clampedOutput.isClamped || clampedError.isClamped;
  const displayOutput = showRaw ? output : clampedOutput.text;
  const displayError = showRaw ? errorText : clampedError.text;
  const clampClass = outputClamped && !showRaw ? 'max-h-44 overflow-auto' : '';

  const rawDuration = running ? null : resolveDurationMs(durationMs, startedAt, completedAt);
  const metaItems: { label: string; value: string }[] = [];
  if (rawDuration !== null) metaItems.push({ label: 'Duration', value: formatToolDuration(rawDuration) });
  if (output.length > 0) metaItems.push({ label: 'Output', value: formatByteSize(byteLength(output)) });

  return (
    <div className="flex justify-start" data-testid="tool-call-row">
      <div
        className="w-full min-w-0"
        style={{ marginBottom: 8 }}
        data-testid="tool-call-list-item"
        data-tool-call-list-item-key={id ?? ''}
        data-tool-name={toolName ?? ''}
        data-tool-status={running ? 'running' : failed ? 'failed' : status ?? 'complete'}
        data-a11y-announcement-id={id}
      >
        <div
          data-testid={VARIANT_TEST_IDS[variant]}
          data-a11y-chat-announcement={announce}
          className="min-w-0"
        >
          <button
            type="button"
            data-disclosure-row-button=""
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className={TRIGGER_CLASS}
          >
            <span className="shrink-0 text-muted">{icon}</span>
            {label}
            {running ? <span className="shrink-0 text-disabled">…</span> : null}
            <span className="ml-auto flex shrink-0 items-center gap-2">
              <StatusChip label={statusLabel} kind={statusKind} />
              {createdAt ? (
                <span className="shrink-0 text-caption text-muted tabular-nums">{formatTimestamp(createdAt)}</span>
              ) : null}
              <ChevronRightIcon size={12} className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
            </span>
          </button>
          {errorText && !open ? (
            <p className="mt-0.5 truncate pl-6 text-caption text-danger" data-testid="tool-call-error-preview">
              {errorText}
            </p>
          ) : null}
          {open ? (
            <div
              className="mt-1 w-full overflow-hidden rounded-medium border border-muted bg-default"
              data-testid="tool-call-output"
            >
              <div className="flex items-center justify-between gap-3 border-b border-muted px-3 py-1.5 text-body-small text-muted">
                <span className="min-w-0 truncate font-mono">{toolName ? toolName : labelOverride || ''}</span>
                <span className={`flex shrink-0 items-center gap-1 ${failed ? 'text-danger' : ''}`}>
                  <StatusIcon kind={statusKind} />
                  {statusLabel}
                </span>
              </div>
              {variant === 'bash' ? (
                <div
                  className="border-b border-muted px-3 py-2"
                  data-selectable="true"
                >
                  <pre className="whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-default">
                    <span className="select-none text-muted">$ </span>
                    {command || '(no command provided)'}
                  </pre>
                </div>
              ) : null}
              {argsText.length > 0 && (variant !== 'bash' || !command) ? (
                <div className="border-b border-muted px-3 py-2" data-testid="tool-call-arguments">
                  <pre
                    className="select-text whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-default"
                    data-selectable="true"
                  >
                    {argsText}
                  </pre>
                </div>
              ) : null}
              <div className="px-3 py-2" data-testid="tool-call-result">
                <div className="mb-1 flex items-center justify-between gap-2 text-caption text-muted">
                  <span>Output</span>
                  {outputClamped ? (
                    <button
                      type="button"
                      data-testid="tool-call-raw-output"
                      aria-label={`Raw ${displayName} output`}
                      aria-pressed={showRaw}
                      onClick={() => setShowRaw((value) => !value)}
                      className="shrink-0 cursor-pointer rounded-small text-caption text-accent hover:underline focus-visible:outline-2 focus-visible:outline-focus-default"
                    >
                      {showRaw ? 'Show less' : 'Raw output'}
                    </button>
                  ) : null}
                </div>
                {displayError ? (
                  <pre
                    data-testid="tool-call-error"
                    className={`select-text whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-danger ${clampClass}`.trim()}
                    data-selectable="true"
                  >
                    {displayError}
                  </pre>
                ) : null}
                {displayOutput ? (
                  <pre
                    className={`select-text whitespace-pre-wrap break-all font-mono text-code-block leading-code-block ${
                      failed ? 'text-danger' : 'text-muted'
                    } ${clampClass}`.trim()}
                    data-selectable="true"
                  >
                    {displayOutput}
                  </pre>
                ) : null}
                {!errorText && !output ? (
                  <p className="text-body-ui leading-body-ui text-muted">{emptyResultText}</p>
                ) : null}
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
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default ToolCallRow;
