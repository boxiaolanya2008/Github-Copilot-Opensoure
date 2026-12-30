import { useEffect, useState } from 'react';
import { renderRegisteredTool } from './toolRegistry';
import { ToolCardShell, type ToolStatusKind } from './ToolCardShell';
import { FileIcon, SearchIcon, TerminalIcon, ToolIcon } from './icons';
import { FolderIcon, parseListingEntries } from './ViewTool';
import { capitalizeFirst, truncateCommand } from './format';

const BASH_TOOLS = new Set(['bash', 'shell', 'terminal', 'command', 'run_command', 'execute', 'powershell', 'cmd']);
const EDIT_TOOLS = new Set(['edit', 'write', 'write_file', 'create_file', 'apply_patch', 'str_replace_editor', 'create']);
const CREATE_TOOLS = new Set(['create', 'write', 'write_file', 'create_file']);
const SEARCH_TOOLS = new Set(['grep', 'search', 'search_files', 'find', 'glob']);
const VIEW_TOOLS = new Set(['view', 'read', 'read_file', 'open_file', 'cat', 'inspect']);

const OUTPUT_MAX_CHARS = 1200;
const OUTPUT_MAX_LINES = 18;
const BYTE_UNITS = ['KB', 'MB', 'GB', 'TB'];

type ToolVariant = 'bash' | 'edit' | 'search' | 'view' | 'generic';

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
  for (const key of ['query', 'title', 'body']) {
    const value = readString(args, [key]);
    if (value) return truncateCommand(value);
  }
  for (const [key, value] of Object.entries(args)) {
    if (typeof value === 'string' && value.trim().length > 0) return `${key}: ${truncateCommand(value.trim())}`;
    if (typeof value === 'number' || typeof value === 'boolean') return `${key}: ${String(value)}`;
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
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return seconds ? `${minutes}m ${seconds}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes ? `${hours}h ${restMinutes}m` : `${hours}h`;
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
  return { output: '', error: '' };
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

function statusKindOf(status: string | undefined, success: boolean | undefined, running: boolean): ToolStatusKind {
  if (running) return 'running';
  if (status === 'failed' || status === 'error' || success === false) return 'error';
  if (status === 'cancelled' || status === 'interrupted') return 'cancelled';
  return 'success';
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
      <TerminalIcon size={12} className="shrink-0" />
    ) : variant === 'view' || variant === 'edit' ? (
      <FileIcon size={12} className="shrink-0" />
    ) : variant === 'search' ? (
      <SearchIcon size={12} className="shrink-0" />
    ) : (
      <ToolIcon size={12} className="shrink-0" />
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
  const listingEntries = variant === 'generic' && !failed ? parseListingEntries(toolName, result, content, failed) : null;
  const hasListing = listingEntries !== null && listingEntries.length > 0;
  const listingClamped = listingEntries !== null && listingEntries.length > OUTPUT_MAX_LINES;
  const visibleEntries =
    listingEntries && listingClamped && !showRaw ? listingEntries.slice(0, OUTPUT_MAX_LINES) : listingEntries ?? [];
  const statusLabel = statusLabelOf(status, success, running);
  const displayName = toolName?.trim() || 'Tool call';

  const clampedOutput = clampText(output);
  const clampedError = clampText(errorText);
  const outputClamped = clampedOutput.isClamped || clampedError.isClamped || listingClamped;
  const displayOutput = showRaw ? output : clampedOutput.text;
  const displayError = showRaw ? errorText : clampedError.text;
  const clampClass = outputClamped && !showRaw ? 'max-h-44 overflow-auto' : '';

  const rawDuration = running ? null : resolveDurationMs(durationMs, startedAt, completedAt);
  const durationLabel = rawDuration !== null ? formatToolDuration(rawDuration) : undefined;
  const metaItems: { label: string; value: string }[] = [];
  if (rawDuration !== null) metaItems.push({ label: 'Duration', value: formatToolDuration(rawDuration) });
  if (output.length > 0) metaItems.push({ label: 'Output', value: formatByteSize(byteLength(output)) });

  const hasCommand = variant === 'bash';
  const hasResultContent = Boolean(displayError || displayOutput || hasListing);
  const hasBodyContent = hasCommand || hasResultContent;

  return (
    <ToolCardShell
      title={label}
      titleAttr={command || path || pattern || undefined}
      icon={icon}
      statusLabel={statusLabel}
      statusKind={statusKind}
      durationLabel={durationLabel}
      createdAt={createdAt}
      defaultExpanded={defaultOpen}
      expanded={open}
      onExpandedChange={setOpen}
      errorPreview={errorText || undefined}
      cardTestId={VARIANT_TEST_IDS[variant]}
      announcement={announce}
      announcementId={id}
      listItemKey={id}
      toolName={toolName}
      toolStatus={running ? 'running' : failed ? 'failed' : status ?? 'complete'}
    >
      {hasBodyContent ? (
        <>
          {hasCommand ? (
            <div className="px-3 py-2" data-selectable="true">
              <pre className="whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-default">
                <span className="select-none text-muted">$ </span>
                {command || '(no command provided)'}
              </pre>
            </div>
          ) : null}
          {hasResultContent ? (
            <div
              className={`px-3 py-2 ${hasCommand ? 'border-t border-muted' : ''}`.trim()}
              data-testid="tool-call-result"
            >
              {outputClamped ? (
                <div className="mb-1 flex justify-end">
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
                </div>
              ) : null}
              {hasListing ? (
                <div
                  data-testid="directory-listing"
                  data-selectable="true"
                  className={`py-1 ${clampClass}`.trim()}
                >
                  {visibleEntries.map((entry, index) => (
                    <div
                      key={`${entry.name}:${index}`}
                      className="flex items-center gap-2 py-0.5 font-mono text-code-block leading-code-block"
                    >
                      <span aria-hidden="true" className="inline-flex shrink-0 text-muted">
                        {entry.isDir ? <FolderIcon size={12} /> : <FileIcon size={12} />}
                      </span>
                      <span className="min-w-0 truncate text-default">
                        {entry.name}
                        {entry.isDir ? '/' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
              {displayError ? (
                <pre
                  data-testid="tool-call-error"
                  className={`select-text whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-danger ${clampClass}`.trim()}
                  data-selectable="true"
                >
                  {displayError}
                </pre>
              ) : null}
              {!hasListing && displayOutput ? (
                <pre
                  className={`select-text whitespace-pre-wrap break-all font-mono text-code-block leading-code-block ${
                    failed ? 'text-danger' : 'text-muted'
                  } ${clampClass}`.trim()}
                  data-selectable="true"
                >
                  {displayOutput}
                </pre>
              ) : null}
            </div>
          ) : null}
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
        </>
      ) : null}
    </ToolCardShell>
  );
}

export default ToolCallRow;
