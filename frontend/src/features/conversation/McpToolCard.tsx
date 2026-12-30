import { useEffect, useState } from 'react';
import { ChevronRightIcon } from './icons';
import { formatTimestamp } from './format';
import type { ConversationMessage } from './types';

export interface ToolCardProps {
  message: ConversationMessage;
  className?: string;
}

interface McpToolMessage extends ConversationMessage {
  mcpServerName?: string;
  mcpConfigServerName?: string;
  mcpServerDisplayName?: string;
  mcpToolName?: string;
  mcpServerSource?: string;
  mcpServerIcon?: string;
  mcpPresentationSource?: string;
  toolTitle?: string;
  progressMessage?: string;
  ahpInvocationMessage?: string;
  derivedDisplayResult?: unknown;
}

const TRIGGER_CLASS =
  'flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const OFFICE_SERVER_LABELS: Record<string, string> = {
  powerpoint: 'PowerPoint',
  'powerpoint-agent-ui-mcp': 'PowerPoint',
  'word-agent-mcp': 'Word',
  'word-agent-ui-mcp': 'Word',
  'excel-agent-mcp': 'Excel',
  'excel-agent-ui-mcp': 'Excel',
};

/**
 * Parses the two MCP tool-name forms used by the original client
 * (`mcp__server__tool` and `mcp.server.tool`).
 */
export function parseMcpToolName(name: string | undefined): { serverName: string; toolName: string } | null {
  if (!name) return null;
  if (name.startsWith('mcp__')) {
    const rest = name.slice(5);
    const index = rest.indexOf('__');
    if (index > 0 && index < rest.length - 2) {
      return { serverName: rest.slice(0, index), toolName: rest.slice(index + 2) };
    }
  }
  if (name.startsWith('mcp.')) {
    const rest = name.slice(4);
    const index = rest.indexOf('.');
    if (index > 0 && index < rest.length - 1) {
      return { serverName: rest.slice(0, index), toolName: rest.slice(index + 1) };
    }
  }
  return null;
}

function isMcpRecord(message: ConversationMessage): boolean {
  const mcp = message as McpToolMessage;
  if (mcp.mcpServerName || mcp.mcpConfigServerName || mcp.mcpToolName) return true;
  return parseMcpToolName(message.toolName) !== null;
}

function humanizeIdentifier(value: string): string {
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

interface McpIdentity {
  serverLabel: string | null;
  toolLabel: string;
}

function resolveIdentity(message: McpToolMessage): McpIdentity {
  const parsed = parseMcpToolName(message.toolName);
  const serverName = message.mcpServerName ?? message.mcpConfigServerName ?? parsed?.serverName ?? '';
  const rawToolName = message.mcpToolName ?? parsed?.toolName ?? '';
  const takeoff = serverName.toLowerCase() === 'takeoff';

  let serverLabel: string | null = null;
  if (!takeoff && serverName) {
    const source = message.mcpServerSource;
    const office =
      source === undefined || source === 'builtin' || source === 'unknown'
        ? OFFICE_SERVER_LABELS[serverName]
        : undefined;
    serverLabel = message.mcpServerDisplayName?.trim() || office || humanizeIdentifier(serverName);
  }

  const toolTitle = message.toolTitle?.trim();
  let toolLabel: string;
  if (rawToolName) {
    const useTitle =
      toolTitle &&
      !toolTitle.endsWith(`/${rawToolName}`) &&
      (message.mcpPresentationSource === 'cloud' || toolTitle !== rawToolName);
    toolLabel = useTitle ? toolTitle : humanizeIdentifier(rawToolName);
  } else {
    toolLabel = 'MCP tool';
  }

  return { serverLabel, toolLabel };
}

function normalizeArguments(raw: unknown, content: string): Record<string, unknown> | null {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  const text = typeof raw === 'string' ? raw : content;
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

function firstString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return '';
}

function argumentPreview(args: Record<string, unknown> | null): string {
  if (!args) return '';
  const preferred = firstString(args, ['query', 'title', 'body']);
  if (preferred) return preferred;
  for (const [key, value] of Object.entries(args)) {
    if (typeof value === 'string' && value.trim().length > 0) return `${key}: ${value.trim()}`;
    if (typeof value === 'number' || typeof value === 'boolean') return `${key}: ${String(value)}`;
  }
  return '';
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

/** Strips the `MCP server '<name>':` / `MCP request failed:` prefixes the original client removes. */
function cleanMcpError(error: string): string {
  return error
    .trim()
    .replace(/^MCP server '[^']+':\s*/i, '')
    .replace(/^MCP request failed:\s*/i, '')
    .trim();
}

function McpToolIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d="M6.5 1.75a.75.75 0 0 1 1.5 0V4h1V1.75a.75.75 0 0 1 1.5 0V4h1.25c.41 0 .75.34.75.75v3.5a4.25 4.25 0 0 1-3.5 4.175V14.5a.75.75 0 0 1-1.5 0v-2.075A4.25 4.25 0 0 1 4 8.25v-3.5c0-.41.34-.75.75-.75H6V1.75Zm-.75 3V8.25a2.75 2.75 0 0 0 5.5 0V4.75h-5.5Z" />
    </svg>
  );
}

function McpErrorIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM8 3a5 5 0 1 1 0 10A5 5 0 0 1 8 3Zm-.75 2.5h1.5v3.25h-1.5V5.5Zm0 4.25h1.5v1.5h-1.5v-1.5Z" />
    </svg>
  );
}

export function McpToolCard({ message, className }: ToolCardProps) {
  const [open, setOpen] = useState(false);
  const mcpMessage = message as McpToolMessage;
  const isMcp = isMcpRecord(message);
  const running = message.status === 'running' || message.status === 'streaming';
  const failed = message.status === 'failed' || message.status === 'error' || message.success === false;
  const cancelled = message.status === 'cancelled' || message.status === 'interrupted';

  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  if (!isMcp) return null;

  const { serverLabel, toolLabel } = resolveIdentity(mcpMessage);
  const args = normalizeArguments(message.arguments, message.content);
  const argsText = args ? JSON.stringify(args, null, 2) : typeof message.arguments === 'string' ? message.arguments : '';
  const preview = argumentPreview(args);
  const { output, error } = extractResult(message.result ?? mcpMessage.derivedDisplayResult);
  const cleanedError = failed ? cleanMcpError(error) : '';
  const errorText = cleanedError || (failed && !output ? 'No error details' : '');
  const progressText = (mcpMessage.progressMessage ?? mcpMessage.ahpInvocationMessage ?? '').trim();
  const statusLabel = running ? 'Running' : failed ? 'Failed' : cancelled ? 'Cancelled' : 'Completed';
  const statusClass = running ? 'text-muted' : failed || cancelled ? 'text-danger' : 'text-muted';
  const emptyResultText = running ? 'Running...' : failed ? 'No error details' : 'No output';
  const labelText = serverLabel ? `${serverLabel} · ${toolLabel}` : toolLabel;
  const dataStatus = running ? 'running' : failed ? 'failed' : message.status ?? 'complete';

  return (
    <div
      className={`flex justify-start ${className ?? ''}`.trim()}
      data-testid="mcp-tool-call"
      data-tool-name={message.toolName ?? ''}
      data-tool-status={dataStatus}
      data-mcp-server={serverLabel ?? ''}
      data-mcp-tool={toolLabel}
      data-tool-call-list-item-key={message.toolCallId ?? message.id}
      data-a11y-announcement-id={message.toolCallId ?? message.id}
    >
      <div className="w-full min-w-0" style={{ marginBottom: 8 }}>
        <div data-a11y-chat-announcement="tool-call" className="min-w-0">
          <button
            type="button"
            data-disclosure-row-button=""
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className={TRIGGER_CLASS}
          >
            <span className="shrink-0 text-muted">
              {failed ? (
                <McpErrorIcon size={14} className="text-danger" />
              ) : (
                <McpToolIcon size={14} />
              )}
            </span>
            <span className="flex h-[1lh] min-w-0 items-baseline gap-1.5">
              <span className="min-w-0 truncate text-default" title={message.toolName || labelText}>
                {labelText}
              </span>
              {running ? <span className="shrink-0 text-disabled">…</span> : null}
              {preview && !open ? (
                <span className="min-w-0 max-w-[250px] truncate font-mono text-code-inline text-disabled">
                  {preview}
                </span>
              ) : null}
            </span>
            <span className="ml-auto flex shrink-0 items-center gap-2">
              <span
                data-testid="tool-call-status"
                className={`inline-flex shrink-0 items-center gap-1 text-caption tabular-nums ${statusClass}`}
              >
                {running ? (
                  <svg className="size-3 shrink-0 animate-spin" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
                    <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                ) : null}
                <span>{statusLabel}</span>
              </span>
              {message.createdAt ? (
                <span className="shrink-0 text-caption text-muted tabular-nums">{formatTimestamp(message.createdAt)}</span>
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
                <span className="min-w-0 truncate font-mono">{message.toolName ?? labelText}</span>
                <span className={failed ? 'shrink-0 text-danger' : 'shrink-0'}>{statusLabel}</span>
              </div>
              {running && progressText ? (
                <div className="border-b border-muted px-3 py-2" data-testid="tool-call-progress">
                  <div className="mb-1 text-caption text-muted">Progress</div>
                  <pre
                    className="select-text whitespace-pre-wrap break-all text-body-ui leading-body-ui text-muted"
                    data-selectable="true"
                  >
                    {progressText}
                  </pre>
                </div>
              ) : null}
              {argsText.length > 0 ? (
                <div className="border-b border-muted px-3 py-2" data-testid="tool-call-arguments">
                  <div className="mb-1 text-caption text-muted">Arguments</div>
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

export default McpToolCard;
