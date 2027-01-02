import type { ReactNode } from 'react';
import { SpinnerIcon, ToolIcon } from './icons';
import { ToolCardShell, type ToolStatusKind } from './ToolCardShell';
import { ToolCodeView } from './ToolCodeView';
import { parseToolArguments, readArgumentString } from './toolTitles';
import type { ConversationMessage, ToolCardProps } from './types';

export interface SwarmToolCardProps extends ToolCardProps {
  onOpenAgent?: (agentId: string, sessionId?: string) => void;
}

export interface SwarmAgentEntry {
  id: string;
  name: string;
  role: string;
  status: string;
  sessionId: string;
}

const AGENT_ID_KEYS = ['agent_id', 'agentId', 'id'];
const AGENT_NAME_KEYS = ['name', 'agent_name', 'agentName', 'role_name', 'title'];
const ROLE_KEYS = ['role', 'agent_role', 'agentRole'];
const SESSION_ID_KEYS = ['session_id', 'sessionId', 'target_session_id', 'child_session_id', 'session'];
const FROM_KEYS = ['from_agent_id', 'fromAgentId', 'from', 'sender', 'sender_id', 'senderId'];
const TO_KEYS = ['to_agent_id', 'toAgentId', 'to', 'target', 'target_agent_id', 'targetAgentId', 'recipient'];
const MESSAGE_KEYS = ['message', 'content', 'text', 'prompt', 'body'];

export const OPEN_SWARM_AGENT_EVENT = 'copilot:open-agent';

export interface OpenSwarmAgentDetail {
  agentId: string;
  sessionId?: string;
}

// Falls back to a window event when no panel host passes onOpenAgent, so the button stays functional in the timeline.
export function requestOpenSwarmAgent(
  onOpenAgent: SwarmToolCardProps['onOpenAgent'],
  agentId: string,
  sessionId?: string,
): void {
  if (!agentId) return;
  if (onOpenAgent) {
    onOpenAgent(agentId, sessionId);
    return;
  }
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  window.dispatchEvent(
    new CustomEvent<OpenSwarmAgentDetail>(OPEN_SWARM_AGENT_EVENT, {
      detail: { agentId, ...(sessionId ? { sessionId } : {}) },
    }),
  );
}

export function swarmArgumentRecord(message: ConversationMessage): Record<string, unknown> | null {
  const raw = message.arguments !== undefined && message.arguments !== null ? message.arguments : message.content;
  return parseToolArguments(raw, typeof raw === 'string' ? raw : message.content);
}

function readField(record: Record<string, unknown> | null, keys: string[]): string {
  return record ? readArgumentString(record, keys) : '';
}

function degradedText(message: ConversationMessage): string {
  const raw = message.arguments;
  if (typeof raw === 'string' && raw.trim().length > 0) return raw.trim();
  if (raw !== undefined && raw !== null) {
    try {
      return JSON.stringify(raw);
    } catch {
      return '';
    }
  }
  return (message.content ?? '').trim();
}

function readResultValue(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return value;
  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

function extractResultRecord(result: unknown): Record<string, unknown> | null {
  const parsed = readResultValue(result);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  return null;
}

// Engine tool_result payloads arrive as `{ content: string, metadata? }`; metadata fields sit beside content.
function resultFieldSources(result: unknown): Array<Record<string, unknown>> {
  const record = extractResultRecord(result);
  if (!record) return [];
  const sources: Array<Record<string, unknown>> = [];
  const metadata = readResultValue(record.metadata);
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    sources.push(metadata as Record<string, unknown>);
  }
  if (record.agent && typeof record.agent === 'object' && !Array.isArray(record.agent)) {
    sources.push(record.agent as Record<string, unknown>);
  }
  sources.push(record);
  return sources;
}

function resultContentText(result: unknown): string {
  if (result === null || result === undefined) return '';
  if (typeof result === 'string') return result;
  const record = extractResultRecord(result);
  if (!record) return '';
  for (const key of ['content', 'output', 'text']) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value;
  }
  return '';
}

const SPAWNED_AGENT_RE = /Spawned agent\s+(.+?)\s+\(([^()\s]+)\)(?:\s+session=(\S+))?/;
const AGENT_LINE_RE = /^(.+)\s+\(([^()]+)\)(?:\s+role=(\S*))?\s+status=(\S+)(?:\s+session=(\S+))?(?:\s+model=\S+)?$/;

export function parseSpawnedAgentText(text: string): { agentId: string; sessionId: string; name: string } | null {
  if (!text) return null;
  const match = text.match(SPAWNED_AGENT_RE);
  if (!match) return null;
  return { name: (match[1] ?? '').trim(), agentId: (match[2] ?? '').trim(), sessionId: (match[3] ?? '').trim() };
}

export function parseAgentLines(text: string): SwarmAgentEntry[] {
  if (!text) return [];
  const agents: SwarmAgentEntry[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(AGENT_LINE_RE);
    if (!match) continue;
    const name = (match[1] ?? '').trim();
    const id = (match[2] ?? '').trim();
    if (!name && !id) continue;
    agents.push({
      id,
      name: name || id || 'Agent',
      role: (match[3] ?? '').trim(),
      status: (match[4] ?? '').trim(),
      sessionId: (match[5] ?? '').trim(),
    });
  }
  return agents;
}

function extractAgentsFromResult(result: unknown): SwarmAgentEntry[] {
  const parsed = readResultValue(result);
  let list: unknown[] | null = null;
  if (Array.isArray(parsed)) list = parsed;
  else if (parsed && typeof parsed === 'object') {
    const record = parsed as Record<string, unknown>;
    for (const key of ['agents', 'items', 'results', 'data']) {
      const value = readResultValue(record[key]);
      if (Array.isArray(value)) {
        list = value;
        break;
      }
    }
  }
  if (list) {
    const agents: SwarmAgentEntry[] = [];
    for (const entry of list) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const record = entry as Record<string, unknown>;
      const name = readField(record, AGENT_NAME_KEYS);
      const id = readField(record, AGENT_ID_KEYS);
      const sessionId = readField(record, SESSION_ID_KEYS);
      if (!name && !id && !sessionId) continue;
      agents.push({
        id,
        name: name || id || 'Agent',
        role: readField(record, ROLE_KEYS),
        status: readField(record, ['status', 'state']),
        sessionId,
      });
    }
    if (agents.length > 0) return agents;
  }
  return parseAgentLines(resultContentText(result));
}

function resultText(result: unknown): string {
  if (result === null || result === undefined) return '';
  if (typeof result === 'string') return result;
  if (typeof result === 'number' || typeof result === 'boolean') return String(result);
  const content = resultContentText(result);
  if (content) return content;
  try {
    return JSON.stringify(result, null, 2);
  } catch {
    return '';
  }
}

function isRunningStatus(message: ConversationMessage): boolean {
  const status = (message.status ?? '').trim().toLowerCase();
  return status === 'running' || status === 'streaming' || status === 'pending';
}

function isFailedStatus(message: ConversationMessage): boolean {
  const status = (message.status ?? '').trim().toLowerCase();
  return status === 'failed' || status === 'error' || message.success === false || message.isError === true;
}

function statusOf(message: ConversationMessage): { label: string; kind: ToolStatusKind; running: boolean } {
  if (isRunningStatus(message)) return { label: 'Running', kind: 'running', running: true };
  if (isFailedStatus(message)) return { label: 'Failed', kind: 'error', running: false };
  return { label: 'Completed', kind: 'success', running: false };
}

function statusIcon(running: boolean) {
  return running ? <SpinnerIcon size={12} className="shrink-0" /> : <ToolIcon size={12} className="shrink-0" />;
}

function messageLabel(record: Record<string, unknown> | null): string {
  return readField(record, MESSAGE_KEYS);
}

function agentDisplay(record: Record<string, unknown> | null, keys: string[]): string {
  return readField(record, keys);
}

function DegradedBody({ text }: { text: string }) {
  return (
    <div className="px-3 py-2" data-testid="swarm-tool-degraded">
      <pre className="whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-default" data-selectable="true">
        {text || '(no arguments)'}
      </pre>
    </div>
  );
}

function CardShell({
  title,
  titleAttr,
  icon,
  statusLabel,
  statusKind,
  message,
  defaultExpanded,
  copyText,
  children,
}: {
  title: string;
  titleAttr?: string;
  icon: ReactNode;
  statusLabel: string;
  statusKind: ToolStatusKind;
  message: ConversationMessage;
  defaultExpanded?: boolean;
  copyText?: string;
  children: React.ReactNode;
}) {
  return (
    <ToolCardShell
      title={<span className="min-w-0 truncate">{title}</span>}
      titleAttr={titleAttr}
      icon={icon}
      statusLabel={statusLabel}
      statusKind={statusKind}
      createdAt={message.createdAt}
      durationMs={message.durationMs}
      defaultExpanded={defaultExpanded}
      cardTestId="swarm-tool-card"
      plain
      copyText={copyText}
      showCopyButton={false}
      listItemKey={message.toolCallId ?? message.id}
      toolName={message.toolName}
      toolStatus={isRunningStatus(message) ? 'running' : isFailedStatus(message) ? 'failed' : 'complete'}
    >
      {children}
    </ToolCardShell>
  );
}

export function SwarmSpawnToolCard({ message, className, onOpenAgent }: SwarmToolCardProps) {
  const record = swarmArgumentRecord(message);
  const status = statusOf(message);
  const argumentName = agentDisplay(record, AGENT_NAME_KEYS);
  const role = agentDisplay(record, ROLE_KEYS);
  const sources = resultFieldSources(message.result);
  const spawned = parseSpawnedAgentText(resultContentText(message.result));
  const fromResult = extractAgentsFromResult(message.result)[0];
  const resultAgentId =
    sources.map((source) => readField(source, AGENT_ID_KEYS)).find(Boolean) ||
    spawned?.agentId ||
    fromResult?.id ||
    '';
  const resultSessionId =
    sources.map((source) => readField(source, SESSION_ID_KEYS)).find(Boolean) ||
    spawned?.sessionId ||
    fromResult?.sessionId ||
    '';
  const agentName = argumentName || spawned?.name || fromResult?.name || '';
  const agentId = agentDisplay(record, AGENT_ID_KEYS) || resultAgentId;
  const sessionId = agentDisplay(record, SESSION_ID_KEYS) || resultSessionId || resultAgentId;
  const effectiveAgentId = agentId || resultAgentId || sessionId;
  const prompt = messageLabel(record);
  const rawText = degradedText(message);
  const title = agentName ? `Spawn sub-agent ${agentName}` : status.running ? 'Spawning sub-agent' : 'Spawn sub-agent';
  const resultOutput = resultText(message.result);

  return (
    <div className={className} data-testid="swarm-tool-variant" data-swarm-variant="spawn">
      <CardShell
        title={title}
        titleAttr={role ? `${agentName}${role ? ` · ${role}` : ''}` : agentName || undefined}
        icon={statusIcon(status.running)}
        statusLabel={status.label}
        statusKind={status.kind}
        message={message}
        defaultExpanded
        copyText={resultOutput}
      >
        <div className="flex flex-col gap-2 px-3 py-2" data-testid="swarm-tool-spawn-body">
          {record ? (
            <>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="text-body-small leading-body-small text-muted">Agent</span>
                <span className="min-w-0 truncate text-body-medium leading-body-medium text-default" data-testid="swarm-tool-agent-name">
                  {agentName || '(unnamed)'}
                </span>
                {role ? (
                  <span className="rounded-small bg-muted px-1.5 py-0.5 text-caption leading-caption text-muted" data-testid="swarm-tool-agent-role">
                    {role}
                  </span>
                ) : null}
              </div>
              {sessionId ? (
                <div className="flex min-w-0 items-center gap-2 text-body-small leading-body-small">
                  <span className="shrink-0 text-muted">Session</span>
                  <span className="min-w-0 truncate font-mono text-muted" data-testid="swarm-tool-session-id">
                    {sessionId}
                  </span>
                </div>
              ) : null}
              {prompt ? (
                <div className="min-w-0">
                  <span className="text-body-small leading-body-small text-muted">Prompt</span>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-body-ui leading-body-ui text-default" data-testid="swarm-tool-prompt">
                    {prompt}
                  </p>
                </div>
              ) : null}
              {effectiveAgentId ? (
                <button
                  type="button"
                  data-testid="swarm-open-agent"
                  data-agent-id={effectiveAgentId}
                  data-session-id={sessionId || undefined}
                  onClick={() => requestOpenSwarmAgent(onOpenAgent, effectiveAgentId, sessionId || undefined)}
                  className="inline-flex w-fit cursor-pointer items-center gap-1 rounded-small px-1.5 py-0.5 text-body-small leading-body-small text-accent transition-colors hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                >
                  View sub-agent
                </button>
              ) : null}
            </>
          ) : (
            <DegradedBody text={rawText} />
          )}
          {resultOutput ? (
            <ToolCodeView code={resultOutput} language="text" maxHeightClassName="max-h-48" />
          ) : null}
        </div>
      </CardShell>
    </div>
  );
}

export function SwarmMessageToolCard({ message, className, onOpenAgent }: SwarmToolCardProps) {
  const record = swarmArgumentRecord(message);
  const status = statusOf(message);
  const from = agentDisplay(record, FROM_KEYS);
  const resultRecord = extractResultRecord(message.result);
  const to = agentDisplay(record, TO_KEYS) || readField(resultRecord, TO_KEYS);
  const content = messageLabel(record);
  const rawText = degradedText(message);
  const title = status.running ? 'Sending message to sub-agent' : 'Send message to sub-agent';
  const preview = content.length > 200 ? `${content.slice(0, 200)}…` : content;
  const targetId = to;
  const targetSessionId = readField(resultRecord, SESSION_ID_KEYS) || undefined;

  return (
    <div className={className} data-testid="swarm-tool-variant" data-swarm-variant="message">
      <CardShell
        title={title}
        titleAttr={to ? `to: ${to}` : undefined}
        icon={statusIcon(status.running)}
        statusLabel={status.label}
        statusKind={status.kind}
        message={message}
        defaultExpanded
        copyText={content}
      >
        <div className="flex flex-col gap-2 px-3 py-2" data-testid="swarm-tool-message-body">
          {record ? (
            <>
              <div className="flex min-w-0 items-center gap-1.5 text-body-small leading-body-small text-muted" data-testid="swarm-tool-route">
                <span className="min-w-0 truncate" data-testid="swarm-tool-from">
                  {from || 'main'}
                </span>
                <span aria-hidden="true">→</span>
                <span className="min-w-0 truncate" data-testid="swarm-tool-to">
                  {to || 'main'}
                </span>
                {targetId ? (
                  <button
                    type="button"
                    data-testid="swarm-open-agent"
                    data-agent-id={targetId}
                    data-session-id={targetSessionId}
                    onClick={() => requestOpenSwarmAgent(onOpenAgent, targetId, targetSessionId)}
                    className="ml-auto inline-flex w-fit shrink-0 cursor-pointer items-center gap-1 rounded-small px-1.5 py-0.5 text-body-small leading-body-small text-accent transition-colors hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                  >
                    View sub-agent
                  </button>
                ) : null}
              </div>
              <p
                className="whitespace-pre-wrap break-words text-body-ui leading-body-ui text-default"
                data-testid="swarm-tool-message-preview"
              >
                {preview || '(empty message)'}
              </p>
            </>
          ) : (
            <DegradedBody text={rawText} />
          )}
        </div>
      </CardShell>
    </div>
  );
}

export function SwarmListToolCard({ message, className, onOpenAgent }: SwarmToolCardProps) {
  const record = swarmArgumentRecord(message);
  const status = statusOf(message);
  const agents = extractAgentsFromResult(message.result);
  const rawText = degradedText(message);
  const title = status.running ? 'Listing sub-agents' : 'List sub-agents';

  return (
    <div className={className} data-testid="swarm-tool-variant" data-swarm-variant="list">
      <CardShell
        title={title}
        icon={statusIcon(status.running)}
        statusLabel={status.label}
        statusKind={status.kind}
        message={message}
        defaultExpanded
        copyText={agents.length === 0 ? '' : resultText(message.result)}
      >
        <div className="px-3 py-2" data-testid="swarm-tool-list-body">
          {agents.length > 0 ? (
            <table className="w-full table-fixed border-collapse text-body-small leading-body-small" data-testid="swarm-agent-table">
              <thead>
                <tr className="text-left text-muted">
                  <th className="py-1 pr-2 font-normal">Name</th>
                  <th className="py-1 pr-2 font-normal">Role</th>
                  <th className="py-1 pr-2 font-normal">Status</th>
                </tr>
              </thead>
              <tbody>
                {agents.map((agent, index) => {
                  const targetId = agent.id || agent.sessionId;
                  const open = () => requestOpenSwarmAgent(onOpenAgent, targetId, agent.sessionId || undefined);
                  return (
                    <tr
                      key={`${targetId}-${index}`}
                      className="border-t border-muted"
                      data-testid="swarm-agent-row"
                      data-agent-id={targetId}
                    >
                      <td className="py-1 pr-2">
                        <button
                          type="button"
                          data-testid="swarm-open-agent"
                          data-agent-id={targetId}
                          data-session-id={agent.sessionId || undefined}
                          onClick={open}
                          className="block max-w-full cursor-pointer truncate text-left text-default hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                        >
                          <span data-testid="swarm-tool-agent-name">{agent.name}</span>
                        </button>
                      </td>
                      <td className="truncate py-1 pr-2 text-muted" data-testid="swarm-tool-agent-role">
                        {agent.role || '—'}
                      </td>
                      <td className="truncate py-1 pr-2 text-muted" data-testid="swarm-tool-agent-status">
                        {agent.status || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : record ? (
            <p className="text-body-small leading-body-small text-muted" data-testid="swarm-tool-empty">
              {status.running ? 'Listing sub-agents…' : 'No sub-agents'}
            </p>
          ) : (
            <DegradedBody text={rawText} />
          )}
        </div>
      </CardShell>
    </div>
  );
}

export function SwarmWaitToolCard({ message, className }: SwarmToolCardProps) {
  const record = swarmArgumentRecord(message);
  const status = statusOf(message);
  const target = agentDisplay(record, [...AGENT_ID_KEYS, ...AGENT_NAME_KEYS]);
  const rawText = degradedText(message);
  const resultOutput = resultText(message.result);
  return (
    <div className={className} data-testid="swarm-tool-variant" data-swarm-variant="wait">
      <CardShell
        title={target ? `${status.running ? 'Waiting for' : 'Waited for'} ${target}` : 'Wait for sub-agent'}
        icon={statusIcon(status.running)}
        statusLabel={status.label}
        statusKind={status.kind}
        message={message}
        defaultExpanded
        copyText={resultOutput}
      >
        <div className="flex flex-col gap-2 px-3 py-2" data-testid="swarm-tool-wait-body">
          {record ? (
            resultOutput ? (
              <ToolCodeView code={resultOutput} language="text" maxHeightClassName="max-h-48" />
            ) : (
              <p className="text-body-small leading-body-small text-muted">{status.running ? 'Waiting…' : 'No output'}</p>
            )
          ) : (
            <DegradedBody text={rawText} />
          )}
        </div>
      </CardShell>
    </div>
  );
}

export function SwarmCancelToolCard({ message, className }: SwarmToolCardProps) {
  const record = swarmArgumentRecord(message);
  const status = statusOf(message);
  const target = agentDisplay(record, [...AGENT_ID_KEYS, ...AGENT_NAME_KEYS]);
  const rawText = degradedText(message);
  const resultOutput = resultText(message.result);
  return (
    <div className={className} data-testid="swarm-tool-variant" data-swarm-variant="cancel">
      <CardShell
        title={target ? `Cancel sub-agent ${target}` : 'Cancel sub-agent'}
        icon={statusIcon(status.running)}
        statusLabel={status.label}
        statusKind={status.kind}
        message={message}
        defaultExpanded
        copyText={resultOutput}
      >
        <div className="flex flex-col gap-2 px-3 py-2" data-testid="swarm-tool-cancel-body">
          {record ? (
            resultOutput ? (
              <ToolCodeView code={resultOutput} language="text" maxHeightClassName="max-h-48" />
            ) : (
              <p className="text-body-small leading-body-small text-muted">{status.running ? 'Cancelling…' : 'Cancelled'}</p>
            )
          ) : (
            <DegradedBody text={rawText} />
          )}
        </div>
      </CardShell>
    </div>
  );
}
