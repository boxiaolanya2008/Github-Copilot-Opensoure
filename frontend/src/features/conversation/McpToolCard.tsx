import { useEffect, useState } from 'react';
import { ChevronRightIcon, ErrorIcon, McpIcon } from './icons';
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
  'group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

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

export interface McpProgressParts {
  headline: string;
  details: string | null;
}

/** Splits a progress line the way the original `dw()` helper does: numeric prefix, headline, optional details. */
export function parseMcpProgress(text: string): McpProgressParts | null {
  const trimmed = text.trim().replace(/^\d+(?:\.\d+)?:\s*/, '').trimStart();
  if (!trimmed) return null;
  const newline = trimmed.indexOf('\n');
  const firstLine = (newline === -1 ? trimmed : trimmed.slice(0, newline)).trim();
  const rest = newline === -1 ? '' : trimmed.slice(newline + 1).trim();
  const headline = firstLine.replace(/:$/, '').trim();
  if (!headline) return null;
  return { headline, details: rest || null };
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

/** Strips the `MCP server '<name>':` / `MCP request failed:` prefixes the original client removes (`Dz`). */
function cleanMcpError(error: string): string {
  return error
    .trim()
    .replace(/^MCP server '[^']+':\s*/i, '')
    .replace(/^MCP request failed:\s*/i, '')
    .trim();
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
  const rawError = failed ? (message.error ?? error ?? output ?? '') : '';
  const errorText = failed ? cleanMcpError(rawError) : '';
  const content = failed ? errorText : output || (typeof message.output === 'string' ? message.output : '');
  const progressText = (
    mcpMessage.progressMessage ??
    mcpMessage.ahpInvocationMessage ??
    message.progress ??
    ''
  ).trim();
  const progress = parseMcpProgress(progressText);
  const statusLabel = running ? 'Running' : failed ? 'Failed' : cancelled ? 'Cancelled' : 'Completed';
  const statusClass = running ? 'text-muted' : failed || cancelled ? 'text-danger' : 'text-muted';
  const emptyResultText = running ? 'Running...' : failed ? 'No error details' : 'No output';
  const labelText = serverLabel ? `${serverLabel} · ${toolLabel}` : toolLabel;
  const runningProgressLabel = running && progress?.details ? progress.details : null;
  const displayLabel = runningProgressLabel ?? labelText;
  const contextText = failed ? errorText : preview;
  const hasDetails = (running && !!progressText) || argsText.length > 0;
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
      <div className="mb-2 w-full min-w-0">
        <div data-a11y-chat-announcement="tool-call" className="min-w-0">
          <button
            type="button"
            data-disclosure-row-button=""
            aria-expanded={open}
            aria-label={running && progress ? `${labelText}: ${progress.headline}` : undefined}
            title={message.toolName || labelText}
            onClick={() => setOpen((value) => !value)}
            className={TRIGGER_CLASS}
          >
            <span
              className="flex size-3.5 shrink-0 items-center justify-center"
              aria-hidden="true"
            >
              {failed ? <ErrorIcon size={12} className="text-danger" /> : <McpIcon size={12} />}
            </span>
            <span className="flex min-w-0 flex-1 items-center gap-1">
              <span
                className={contextText && !open ? 'shrink-0' : 'min-w-0 truncate'}
                data-conversation-activity-slot="label"
              >
                {displayLabel}
              </span>
              {running ? <span className="shrink-0 text-disabled">…</span> : null}
              {contextText && !open ? (
                <span
                  data-testid={failed ? 'tool-call-error-preview' : 'tool-call-argument-preview'}
                  className={`min-w-0 max-w-[250px] truncate text-body-ui leading-body-ui text-disabled ${
                    failed ? '' : 'font-mono'
                  }`}
                >
                  {contextText}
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
          {open ? (
            <div
              className="mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default"
              data-testid="tool-call-output"
            >
              {hasDetails ? (
                <div className={`px-3 py-2 ${content ? 'border-b border-muted' : ''}`}>
                  <dl className="min-w-0 space-y-2">
                    {running && progressText ? (
                      <div className="min-w-0" data-testid="tool-call-progress">
                        <dt className="mb-1 text-body-small text-muted">Progress</dt>
                        <dd className="min-w-0">
                          <span
                            className="block break-all text-body-ui leading-body-ui text-muted"
                            data-selectable="true"
                          >
                            {progressText}
                          </span>
                        </dd>
                      </div>
                    ) : null}
                    {argsText.length > 0 ? (
                      <div className="min-w-0" data-testid="tool-call-arguments">
                        <dt className="mb-1 text-body-small text-muted">Arguments</dt>
                        <dd className="min-w-0">
                          <pre
                            className="max-h-40 min-w-0 overflow-auto whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-default"
                            data-selectable="true"
                          >
                            {argsText}
                          </pre>
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </div>
              ) : null}
              <div className="relative w-full" data-testid="tool-call-output-body">
                <div
                  data-testid="tool-call-result"
                  data-selectable={content ? 'true' : undefined}
                  className="px-3 py-2"
                >
                  {content ? (
                    <pre
                      data-testid={failed ? 'tool-call-error' : undefined}
                      className={`min-w-0 whitespace-pre-wrap break-all font-mono text-code-block leading-code-block ${
                        failed ? 'text-danger' : 'text-default'
                      }`}
                    >
                      {content}
                    </pre>
                  ) : (
                    <div className="text-body-ui leading-body-ui text-muted">{emptyResultText}</div>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default McpToolCard;
