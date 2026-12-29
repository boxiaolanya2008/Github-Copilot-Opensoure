import { useState } from 'react';
import { ChevronRightIcon, FileIcon, SearchIcon, TerminalIcon, ToolIcon } from './icons';
import { capitalizeFirst, formatTimestamp, truncateCommand } from './format';

const TRIGGER_CLASS =
  'flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const BASH_TOOLS = new Set(['bash', 'shell', 'terminal', 'command', 'run_command', 'execute', 'powershell', 'cmd']);
const VIEW_TOOLS = new Set(['view', 'read', 'read_file', 'open_file', 'cat', 'inspect']);
const SEARCH_TOOLS = new Set(['grep', 'search', 'search_files', 'find', 'glob']);
const EDIT_TOOLS = new Set(['edit', 'write', 'write_file', 'create_file', 'apply_patch', 'str_replace_editor']);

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

function resultTextOf(result: unknown): string {
  if (typeof result === 'string') return result;
  if (result && typeof result === 'object') {
    const record = result as Record<string, unknown>;
    if (typeof record.content === 'string') return record.content;
    if (typeof record.text === 'string') return record.text;
    if (typeof record.output === 'string') return record.output;
    try {
      return JSON.stringify(result, null, 2);
    } catch {
      return '';
    }
  }
  return '';
}

function statusLabelOf(status: string | undefined, success: boolean | undefined, running: boolean): string {
  if (running) return 'Running';
  if (status === 'failed' || status === 'error' || success === false) return 'Failed';
  if (status === 'cancelled' || status === 'interrupted') return 'Cancelled';
  return 'Completed';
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

  const derivedLabel = (() => {
    if (labelOverride) return labelOverride;
    if (BASH_TOOLS.has(toolKey)) {
      if (description) return capitalizeFirst(description);
      if (command) return `Ran ${truncateCommand(command)}`;
      if (content) return `Ran ${truncateCommand(content)}`;
      return 'Ran';
    }
    if (VIEW_TOOLS.has(toolKey)) return path ? `Read ${path}` : 'Read';
    if (SEARCH_TOOLS.has(toolKey)) return pattern ? `Searched for ${pattern}` : 'Searched';
    if (EDIT_TOOLS.has(toolKey)) return path ? `Edited ${path}` : 'Edited';
    return toolName && toolName.trim().length > 0 ? toolName : 'Tool call';
  })();

  const preview = BASH_TOOLS.has(toolKey) && description && command ? truncateCommand(command, 96) : '';

  const icon = BASH_TOOLS.has(toolKey) ? (
    <TerminalIcon size={14} className="shrink-0" />
  ) : VIEW_TOOLS.has(toolKey) || EDIT_TOOLS.has(toolKey) ? (
    <FileIcon size={14} className="shrink-0" />
  ) : SEARCH_TOOLS.has(toolKey) ? (
    <SearchIcon size={14} className="shrink-0" />
  ) : (
    <ToolIcon size={14} className="shrink-0" />
  );

  const output = resultTextOf(result);
  const headerText = command || (args ? JSON.stringify(args) : content ?? '');

  return (
    <div className="flex justify-start" data-testid="tool-call-row">
      <div className="w-full min-w-0" data-testid="tool-call-list-item" data-tool-call-list-item-key={id ?? ''}>
        <button
          type="button"
          data-disclosure-row-button=""
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className={TRIGGER_CLASS}
        >
          <span className="shrink-0 text-muted">{icon}</span>
          <span className="min-w-0 truncate">{derivedLabel}</span>
          {preview ? <span className="min-w-0 truncate text-disabled">{preview}</span> : null}
          {createdAt ? <span className="ml-auto shrink-0 text-caption text-muted tabular-nums">{formatTimestamp(createdAt)}</span> : null}
          <ChevronRightIcon size={12} className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
        </button>
        {open ? (
          <div
            className="mt-1 w-full overflow-hidden rounded-medium border border-muted bg-default"
            data-testid="tool-call-output"
          >
            <div className="flex items-center justify-between gap-3 border-b border-muted px-3 py-1.5 text-body-small text-muted">
              <span className="min-w-0 truncate font-mono">{headerText || derivedLabel}</span>
              <span className={failed ? 'shrink-0 text-danger' : 'shrink-0'}>{statusLabelOf(status, success, running)}</span>
            </div>
            {output ? (
              <div className="select-text px-3 py-2" data-selectable="true">
                <pre
                  className={`min-w-0 whitespace-pre-wrap break-all font-mono text-code-block leading-code-block ${
                    failed ? 'text-danger' : 'text-default'
                  }`}
                >
                  {output}
                </pre>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default ToolCallRow;
