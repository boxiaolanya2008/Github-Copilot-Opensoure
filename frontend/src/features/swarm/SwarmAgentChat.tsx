import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { cn, StatusBadge } from '@/components/ui';
import { ConversationTimeline } from '@/features/conversation/ConversationTimeline';
import { parseToolArguments } from '@/features/conversation/toolTitles';
import type { ConversationMessage } from '@/features/conversation/types';
import { meaningfulRoleOf, SWARM_STATUS_LABELS, SWARM_STATUS_TONES, type SwarmAgentItem } from './SwarmAgentList';

export type SwarmMessageKind = 'user' | 'assistant' | 'system' | 'tool' | 'broadcast';

export interface SwarmChatMessage {
  id: string;
  swarmId?: string;
  fromAgentId?: string | null;
  toAgentId?: string | null;
  kind: SwarmMessageKind;
  content: string;
  createdAt?: string;
}

export interface SwarmAgentChatProps {
  agent: SwarmAgentItem | null;
  agents?: readonly SwarmAgentItem[];
  messages: readonly SwarmChatMessage[];
  onSendMessage?: (agentId: string, text: string) => void;
  onBack?: () => void;
  disabled?: boolean;
  className?: string;
}

type SenderRelation = 'self' | 'parent' | 'child' | 'user' | 'system' | 'other';

function senderLabelOf(
  message: SwarmChatMessage,
  agent: SwarmAgentItem,
  agentsById: Map<string, SwarmAgentItem>,
): { label: string; relation: SenderRelation } {
  if (message.kind === 'user') return { label: 'User', relation: 'user' };
  if (message.kind === 'system') return { label: 'System', relation: 'system' };
  const fromId = message.fromAgentId ?? null;
  if (!fromId) return { label: 'User', relation: 'user' };
  if (fromId === agent.id) return { label: agent.name, relation: 'self' };
  if (agent.parentAgentId && fromId === agent.parentAgentId) {
    return { label: `Parent · ${agentsById.get(fromId)?.name ?? 'Main agent'}`, relation: 'parent' };
  }
  const sender = agentsById.get(fromId);
  if (sender && sender.parentAgentId === agent.id) return { label: `Sub-agent · ${sender.name}`, relation: 'child' };
  return { label: sender ? sender.name : fromId, relation: 'other' };
}

const TOOL_CONTENT_PATTERN =
  /^Tool(?:\s+call)?\s*:?\s*([A-Za-z0-9_.-]+)(?:\s+(started|completed|failed|succeeded))?\s*:?\s*([\s\S]*)$/i;

interface ParsedSwarmTool {
  toolName?: string;
  arguments?: unknown;
  result?: unknown;
  success?: boolean;
  status?: string;
}

export function parseSwarmToolContent(content: string): ParsedSwarmTool {
  const text = content.trim();
  const match = TOOL_CONTENT_PATTERN.exec(text);
  if (!match) {
    const parsed = parseToolArguments(text);
    return parsed ? { arguments: parsed } : { result: text };
  }
  const toolName = match[1];
  const phase = (match[2] ?? '').toLowerCase();
  const rest = (match[3] ?? '').trim();
  const payload = rest.length > 0 ? (parseToolArguments(rest) ?? rest) : undefined;
  if (phase === 'started') return { toolName, arguments: payload, status: 'running' };
  if (phase === 'failed') return { toolName, result: payload, success: false, status: 'failed' };
  if (phase === 'completed' || phase === 'succeeded') return { toolName, result: payload, success: true, status: 'complete' };
  return { toolName, result: payload };
}

function isSystemError(content: string): boolean {
  return /^\s*(?:Error:|\[[A-Za-z0-9_]+]\s*)/i.test(content);
}

export function toConversationMessages(
  messages: readonly SwarmChatMessage[],
  agent: SwarmAgentItem,
  agents: readonly SwarmAgentItem[] = [],
): ConversationMessage[] {
  const agentsById = new Map(agents.map((item) => [item.id, item]));
  const conversation: ConversationMessage[] = [];
  for (const message of messages) {
    const sender = senderLabelOf(message, agent, agentsById);
    const showSender = sender.relation === 'parent' || sender.relation === 'child' || sender.relation === 'other';
    if (showSender) {
      conversation.push({
        id: `${message.id}:sender`,
        role: 'system',
        kind: 'system',
        content: sender.label,
        createdAt: message.createdAt,
      });
    }
    if (message.kind === 'tool') {
      conversation.push({
        id: message.id,
        role: 'tool',
        kind: 'tool_call',
        content: message.content,
        createdAt: message.createdAt,
        ...parseSwarmToolContent(message.content),
      });
      continue;
    }
    if (message.kind === 'system') {
      conversation.push({
        id: message.id,
        role: 'system',
        kind: isSystemError(message.content) ? 'error' : 'system',
        content: message.content,
        createdAt: message.createdAt,
      });
      continue;
    }
    conversation.push({
      id: message.id,
      role: message.kind === 'assistant' ? 'assistant' : 'user',
      kind: 'text',
      content: message.content,
      createdAt: message.createdAt,
    });
  }
  return conversation;
}

export function SwarmAgentChat({
  agent,
  agents = [],
  messages,
  onSendMessage,
  onBack,
  disabled = false,
  className,
}: SwarmAgentChatProps) {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  const conversationMessages = useMemo(
    () => (agent ? toConversationMessages(messages, agent, agents) : []),
    [messages, agent, agents],
  );

  useEffect(() => {
    const node = listRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages.length, agent?.id]);

  if (!agent) {
    return (
      <div
        data-testid="swarm-agent-chat"
        className={cn(
          'flex min-h-0 flex-1 flex-col items-center justify-center p-4 text-body-ui text-muted',
          className,
        )}
      >
        Select an agent to view its chat.
      </div>
    );
  }

  const status = SWARM_STATUS_LABELS[agent.status] ? agent.status : 'idle';
  const errorText = status === 'error' ? (agent.lastMessage ?? '').trim() : '';
  const subtitleParts = [
    meaningfulRoleOf(agent),
    agent.modelId,
    SWARM_STATUS_LABELS[status],
  ].filter((part): part is string => Boolean(part));

  const submit = () => {
    const text = draft.trim();
    if (!text || disabled) return;
    onSendMessage?.(agent.id, text);
    setDraft('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <div
      data-testid="swarm-agent-chat"
      className={cn('flex min-h-0 min-w-0 flex-1 flex-col', className)}
      style={{ background: 'var(--background-color-default)' }}
    >
      <div
        className="flex shrink-0 items-center gap-2 border-b border-muted px-3 py-1.5"
        style={{
          background:
            'linear-gradient(90deg, color-mix(in srgb, var(--true-color-blue, #2f81f7) 7%, transparent), transparent 60%)',
        }}
      >
        {onBack ? (
          <button
            type="button"
            data-testid="swarm-agent-back"
            aria-label="Back to agents"
            onClick={onBack}
            className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-medium text-muted hover:bg-control-transparent-hover hover:text-default"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M10 3.5 5.5 8l4.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : null}
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate text-body-ui font-semibold text-default">{agent.name}</span>
          <StatusBadge
            tone={SWARM_STATUS_TONES[status]}
            data-testid="swarm-agent-chat-status"
            data-swarm-status={status}
          >
            {SWARM_STATUS_LABELS[status]}
          </StatusBadge>
          {subtitleParts.length > 0 ? (
            <span data-testid="swarm-agent-chat-subtitle" className="min-w-0 truncate text-body-small text-muted">
              {subtitleParts.join(' · ')}
            </span>
          ) : null}
        </div>
      </div>

      {errorText ? (
        <div
          role="alert"
          data-testid="swarm-agent-error"
          className="flex shrink-0 items-center gap-2 border-b border-muted px-3 py-1.5 text-body-small text-danger"
          style={{ background: 'var(--background-color-attention-muted, var(--bgColor-attention-muted, rgba(212, 167, 44, 0.12)))' }}
        >
          <span className="min-w-0 flex-1 break-words whitespace-pre-wrap">{errorText}</span>
        </div>
      ) : null}

      <div
        ref={listRef}
        data-testid="swarm-agent-messages"
        className="min-h-0 flex-1 overflow-y-auto py-2"
      >
        <ConversationTimeline
          messages={conversationMessages}
          sessionId={agent.id}
          streaming={status === 'running'}
          emptyMessage="No messages from this agent yet."
          hints={[]}
        />
      </div>

      <div className="flex shrink-0 items-end gap-2 border-t border-muted px-3 py-2">
        <textarea
          data-testid="swarm-agent-input"
          aria-label={`Send message to ${agent.name}`}
          placeholder={`Send message to ${agent.name}`}
          value={draft}
          rows={1}
          disabled={disabled}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          className="min-h-8 min-w-0 flex-1 resize-none rounded-medium border border-muted bg-default px-3 py-1.5 text-body-ui text-default outline-none"
        />
        <button
          type="button"
          data-testid="swarm-agent-send"
          disabled={disabled || draft.trim().length === 0}
          onClick={submit}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-full px-3 text-body-ui font-semibold"
          style={{
            background: draft.trim().length > 0 && !disabled ? 'var(--bgColor-emphasis, #25292e)' : 'var(--control-transparent-bgColor-selected, var(--bgColor-neutral-muted, #eaeef2))',
            color: draft.trim().length > 0 && !disabled ? 'var(--fgColor-onEmphasis, #fff)' : '#1f2328',
            opacity: disabled ? 0.5 : 1,
          }}
        >
          Send
        </button>
      </div>
    </div>
  );
}

export default SwarmAgentChat;
