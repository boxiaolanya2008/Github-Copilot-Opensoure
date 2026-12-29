import { useEffect, useState } from 'react';
import { ChevronRightIcon, FileIcon, SearchIcon, TerminalIcon, ToolIcon } from './icons';
import { capitalizeFirst, formatTimestamp, truncateCommand } from './format';

const TRIGGER_CLASS =
  'flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const BASH_TOOLS = new Set(['bash', 'shell', 'terminal', 'command', 'run_command', 'execute', 'powershell', 'cmd']);
const EDIT_TOOLS = new Set(['edit', 'write', 'write_file', 'create_file', 'apply_patch', 'str_replace_editor', 'create']);
const CREATE_TOOLS = new Set(['create', 'write', 'write_file', 'create_file']);
const SEARCH_TOOLS = new Set(['grep', 'search', 'search_files', 'find', 'glob']);
const VIEW_TOOLS = new Set(['view', 'read', 'read_file', 'open_file', 'cat', 'inspect', 'list_dir', 'list_files', 'ls', 'list']);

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

function StatusChip({ label, tone }: { label: string; tone: 'running' | 'failed' | 'muted' }) {
  const toneClass = tone === 'failed' ? 'text-danger' : 'text-muted';
  return (
    <span
      data-testid="tool-call-status"
      className={`inline-flex shrink-0 items-center gap-1 text-caption tabular-nums ${toneClass}`}
    >
      {tone === 'running' ? (
        <svg className="size-3 shrink-0 animate-spin" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
          <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ) : null}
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
}: ToolCallRowProps) {
  const [open, setOpen] = useState(defaultOpen);
  const args = parseArguments(content, rawArguments);
  const toolKey = (toolName ?? '').trim().toLowerCase();
  const command = readString(args, ['command', 'cmd', 'script']);
  const description = readString(args, ['description', 'title']);
  const path = readString(args, ['path', 'file_path', 'filePath', 'file', 'filename']);
  const pattern = readString(args, ['pattern', 'query', 'regex', 'text']);
  const running = status === 'running' || status === 'streaming';
  const failed = status === 'failed' || status === 'error' || success === false;
  const variant = variantOf(toolKey, labelOverride);
  const isCreate = CREATE_TOOLS.has(toolKey);

  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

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
    return <span className="min-w-0 truncate">{name}</span>;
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
  const statusTone = running ? 'running' : failed || status === 'cancelled' || status === 'interrupted' ? 'failed' : 'muted';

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
              <StatusChip label={statusLabel} tone={statusTone} />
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
                <span className={failed ? 'shrink-0 text-danger' : 'shrink-0'}>{statusLabel}</span>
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
                <div className="mb-1 text-caption text-muted">Output</div>
                {errorText ? (
                  <pre
                    data-testid="tool-call-error"
                    className="select-text whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-danger"
                    data-selectable="true"
                  >
                    {errorText}
                  </pre>
                ) : null}
                {output ? (
                  <pre
                    className={`select-text whitespace-pre-wrap break-all font-mono text-code-block leading-code-block ${
                      failed ? 'text-danger' : 'text-muted'
                    }`}
                    data-selectable="true"
                  >
                    {output}
                  </pre>
                ) : null}
                {!errorText && !output ? (
                  <p className="text-body-small text-muted">{emptyResultText}</p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default ToolCallRow;
