import { useState } from 'react';
import { FileIcon, McpIcon, SearchIcon, TerminalIcon, ToolIcon } from './icons';
import { capitalizeFirst } from './format';
import type { ConversationMessage } from './types';

export interface ToolApprovalCardProps {
  message: ConversationMessage;
  className?: string;
  onApprove?: () => void;
  onDeny?: () => void;
}

type ApprovalState = 'pending' | 'approved' | 'denied';

type ToolVariant = 'bash' | 'write' | 'read' | 'search' | 'mcp' | 'generic';

interface ActionCopy {
  variant: ToolVariant;
  title: string;
  denyLabel: string;
}

const BASH_TOOLS = new Set(['bash', 'shell', 'terminal', 'command', 'run_command', 'execute', 'powershell', 'cmd']);
const WRITE_TOOLS = new Set(['edit', 'write', 'write_file', 'create_file', 'apply_patch', 'str_replace_editor', 'create']);
const READ_TOOLS = new Set(['view', 'read', 'read_file', 'open_file', 'cat', 'inspect', 'list_dir', 'list_files', 'ls', 'list']);
const SEARCH_TOOLS = new Set(['grep', 'search', 'search_files', 'find', 'glob']);

function isMcpToolName(toolName: string): boolean {
  const normalized = toolName.trim().toLowerCase();
  return normalized.startsWith('mcp__') || normalized.startsWith('mcp.') || normalized === 'mcp' || normalized.startsWith('mcp_');
}

const APPROVED_STATUSES = new Set([
  'approve',
  'approved',
  'allow',
  'allowed',
  'allow-once',
  'allow-session',
  'allow-location',
  'approve-once',
  'approve-for-session',
  'approve-for-location',
]);

const DENIED_STATUSES = new Set(['deny', 'denied', 'reject', 'rejected', 'decline', 'declined', 'permission_denied']);

const PRIMARY_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-1.5 rounded-medium border border-button-primary-rest bg-button-primary-rest px-3 py-1.5 text-body-ui leading-body-ui text-button-primary-rest transition-colors hover:bg-button-primary-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const DEFAULT_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-1.5 rounded-medium border border-button-default-rest bg-button-default-rest px-3 py-1.5 text-body-ui leading-body-ui text-button-default-rest transition-colors hover:bg-button-default-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

function parseArguments(content: string, rawArguments: unknown): Record<string, unknown> | null {
  if (rawArguments && typeof rawArguments === 'object' && !Array.isArray(rawArguments)) {
    return rawArguments as Record<string, unknown>;
  }
  const text = typeof rawArguments === 'string' ? rawArguments : content;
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

function actionCopyFor(toolKey: string, mcpServerName?: string): ActionCopy {
  if (mcpServerName || isMcpToolName(toolKey)) {
    return { variant: 'mcp', title: 'Use this MCP tool', denyLabel: 'Don\u2019t use this MCP tool' };
  }
  if (BASH_TOOLS.has(toolKey)) {
    return { variant: 'bash', title: 'Run this command', denyLabel: 'Don\u2019t run this command' };
  }
  if (WRITE_TOOLS.has(toolKey)) {
    return { variant: 'write', title: 'Write this file', denyLabel: 'Don\u2019t write this file' };
  }
  if (READ_TOOLS.has(toolKey)) {
    return { variant: 'read', title: 'Read this file', denyLabel: 'Don\u2019t read this file' };
  }
  return {
    variant: SEARCH_TOOLS.has(toolKey) ? 'search' : 'generic',
    title: 'Run this tool',
    denyLabel: 'Don\u2019t run this tool',
  };
}

function stateFromStatus(status: string | undefined): ApprovalState {
  const normalized = (status ?? '').trim().toLowerCase();
  if (!normalized) return 'pending';
  if (DENIED_STATUSES.has(normalized) || /deny|denied|reject|decline/.test(normalized)) return 'denied';
  if (APPROVED_STATUSES.has(normalized) || /approv|allow/.test(normalized)) return 'approved';
  if (/pending|await|required|requested|confirm/.test(normalized)) return 'pending';
  return 'pending';
}

const STATUS_CHIP: Record<ApprovalState, { label: string; className: string }> = {
  pending: { label: 'Approval needed', className: 'border-attention-muted text-attention' },
  approved: { label: 'Approved', className: 'border-muted text-muted' },
  denied: { label: 'Denied', className: 'border-muted text-danger' },
};

function Spinner() {
  return (
    <svg className="size-3 shrink-0 animate-spin" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function ToolApprovalCard({ message, className, onApprove, onDeny }: ToolApprovalCardProps) {
  const [decision, setDecision] = useState<ApprovalState | null>(null);
  const [submitting, setSubmitting] = useState<'approve' | 'deny' | null>(null);

  const args = parseArguments(message.content, message.arguments);
  const toolKey = (message.toolName ?? '').trim().toLowerCase();
  const mcpServerName =
    typeof (message as ConversationMessage & { mcpServerName?: unknown }).mcpServerName === 'string'
      ? ((message as ConversationMessage & { mcpServerName?: string }).mcpServerName ?? '').trim()
      : '';
  const copy = actionCopyFor(toolKey, mcpServerName);
  const command = readString(args, ['command', 'cmd', 'script']);
  const path = readString(args, ['path', 'file_path', 'filePath', 'file', 'filename']);
  const description = readString(args, ['description', 'title']);
  const argsText = args ? JSON.stringify(args, null, 2) : typeof message.arguments === 'string' ? message.arguments : '';
  const state = decision ?? stateFromStatus(message.status);
  const pending = state === 'pending';
  const busy = submitting !== null;
  const toolLabel = humanizeToolName(message.toolName ?? '') || 'Tool call';
  const chip = STATUS_CHIP[state];

  const icon =
    copy.variant === 'bash' ? (
      <TerminalIcon size={14} className="shrink-0" />
    ) : copy.variant === 'write' || copy.variant === 'read' ? (
      <FileIcon size={14} className="shrink-0" />
    ) : copy.variant === 'search' ? (
      <SearchIcon size={14} className="shrink-0" />
    ) : copy.variant === 'mcp' ? (
      <McpIcon size={14} className="shrink-0" />
    ) : (
      <ToolIcon size={14} className="shrink-0" />
    );

  const handleDecision = async (approve: boolean) => {
    if (busy) return;
    const callback = approve ? onApprove : onDeny;
    setSubmitting(approve ? 'approve' : 'deny');
    try {
      await Promise.resolve(callback?.());
      setDecision(approve ? 'approved' : 'denied');
    } catch {
      setSubmitting(null);
      return;
    }
    setSubmitting(null);
  };

  const fileSummaryLabel = copy.variant === 'write' ? 'File change' : 'File read';

  return (
    <div className="flex justify-start" data-testid="tool-approval-row">
      <div
        role="group"
        aria-label={`${copy.title}: ${toolLabel}`}
        data-testid="tool-approval-card"
        data-approval-status={state}
        data-tool-name={message.toolName ?? ''}
        className={`w-full min-w-0 overflow-hidden rounded-large border border-default bg-default text-default ${className ?? ''}`.trim()}
      >
        <div className="flex items-center gap-2 px-3 py-2">
          <span className="shrink-0 text-muted">{icon}</span>
          <span className="min-w-0 flex-1 truncate text-body-ui leading-body-ui font-medium text-default">{copy.title}</span>
          <span
            data-testid="tool-approval-status"
            role="status"
            className={`inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-body-small leading-none ${chip.className}`}
          >
            {chip.label}
          </span>
        </div>
        <div className="flex flex-col gap-2 border-t border-muted px-3 py-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-body-small text-muted">
            <span className="min-w-0 truncate font-mono text-default" title={message.toolName}>
              {message.toolName || toolLabel}
            </span>
            {description ? <span className="min-w-0 truncate">{description}</span> : null}
          </div>
          {command ? (
            <pre
              data-testid="tool-approval-command"
              data-selectable="true"
              className="whitespace-pre-wrap break-all rounded-medium bg-muted px-3 py-2 font-mono text-code-block leading-code-block text-default"
            >
              <span className="select-none text-muted">$ </span>
              {command}
            </pre>
          ) : null}
          {path ? (
            <div
              data-testid="tool-approval-file"
              className="flex min-w-0 items-baseline gap-2 rounded-medium bg-muted px-3 py-2 text-body-small"
            >
              <span className="shrink-0 text-muted">{fileSummaryLabel}</span>
              <span className="min-w-0 truncate font-mono text-default" title={path}>
                {baseName(path)}
              </span>
            </div>
          ) : null}
          {!command && !path && argsText ? (
            <pre
              data-testid="tool-approval-arguments"
              data-selectable="true"
              className="whitespace-pre-wrap break-all rounded-medium bg-muted px-3 py-2 font-mono text-code-block leading-code-block text-default"
            >
              {argsText}
            </pre>
          ) : null}
          {!command && !path && !argsText && message.content.trim() ? (
            <p data-testid="tool-approval-summary" data-selectable="true" className="break-words text-body-small text-default">
              {message.content}
            </p>
          ) : null}
        </div>
        {pending ? (
          <div className="flex flex-col gap-1.5 border-t border-muted px-3 py-2" role="group" aria-label="Tool approval actions">
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="tool-approval-approve"
                disabled={busy}
                aria-busy={submitting === 'approve' || undefined}
                onClick={() => void handleDecision(true)}
                className={PRIMARY_BUTTON_CLASS}
              >
                {submitting === 'approve' ? <Spinner /> : null}
                <span>Approve</span>
              </button>
              <button
                type="button"
                data-testid="tool-approval-deny"
                disabled={busy}
                aria-busy={submitting === 'deny' || undefined}
                onClick={() => void handleDecision(false)}
                className={DEFAULT_BUTTON_CLASS}
              >
                {submitting === 'deny' ? <Spinner /> : null}
                <span>Deny</span>
              </button>
            </div>
            {busy ? (
              <p data-testid="tool-approval-response-pending" className="text-body-small text-muted">
                Sending your response…
              </p>
            ) : null}
          </div>
        ) : (
          <div className="border-t border-muted px-3 py-2 text-body-small text-muted" data-testid="tool-approval-result">
            {state === 'approved' ? `${copy.title} approved.` : `${copy.denyLabel}.`}
          </div>
        )}
      </div>
    </div>
  );
}

export default ToolApprovalCard;
