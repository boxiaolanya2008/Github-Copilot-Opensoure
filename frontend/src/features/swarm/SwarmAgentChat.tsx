import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@/components/ui';
import { MarkdownLite } from '@/features/conversation/MarkdownLite';
import { SWARM_STATUS_LABELS, type SwarmAgentItem } from './SwarmAgentList';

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

const KIND_LABELS: Record<SwarmMessageKind, string> = {
  user: 'User',
  assistant: 'Assistant',
  system: 'System',
  tool: 'Tool call',
  broadcast: 'Broadcast',
};

function senderLabelOf(
  message: SwarmChatMessage,
  agent: SwarmAgentItem,
  agentsById: Map<string, SwarmAgentItem>,
): { label: string; relation: 'self' | 'parent' | 'child' | 'user' | 'system' | 'other' } {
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

const RELATION_CLASSES: Record<string, string> = {
  self: 'self-start bg-muted',
  parent: 'self-start border-l bg-neutral-muted',
  child: 'self-start border-l bg-accent-muted',
  user: 'ml-auto bg-muted',
  system: 'self-start bg-attention-muted italic',
  other: 'self-start bg-muted',
};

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

  useEffect(() => {
    const node = listRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages.length, agent?.id]);

  if (!agent) {
    return (
      <div
        data-testid="swarm-agent-chat"
        className={cn('flex min-h-0 flex-1 flex-col items-center justify-center p-4 text-body-ui text-muted', className)}
      >
        Select an agent to view its chat.
      </div>
    );
  }

  const agentsById = new Map(agents.map((item) => [item.id, item]));
  const status = SWARM_STATUS_LABELS[agent.status] ? agent.status : 'idle';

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
    <div data-testid="swarm-agent-chat" className={cn('flex min-h-0 min-w-0 flex-1 flex-col', className)}>
      <div className="flex shrink-0 items-center gap-2 border-b border-muted p-2">
        {onBack ? (
          <button
            type="button"
            data-testid="swarm-agent-back"
            aria-label="Back to agents"
            onClick={onBack}
            className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-small bg-transparent text-muted hover:bg-control-transparent-hover"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M10 3.5 5.5 8l4.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-body-ui font-semibold text-default">{agent.name}</span>
          <span data-testid="swarm-agent-chat-subtitle" className="truncate text-body-small text-muted">
            {agent.name} · {agent.role || agent.title || 'Agent'} · {SWARM_STATUS_LABELS[status]}
          </span>
        </div>
      </div>

      <div
        ref={listRef}
        data-testid="swarm-agent-messages"
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3"
      >
        {messages.length === 0 ? (
          <p className="text-body-ui text-muted">No messages from this agent yet.</p>
        ) : (
          messages.map((message) => {
            const sender = senderLabelOf(message, agent, agentsById);
            if (message.kind === 'tool') {
              return (
                <details
                  key={message.id}
                  data-testid="swarm-agent-message"
                  data-kind="tool"
                  data-relation={sender.relation}
                  className="w-full max-w-full rounded-medium border border-muted bg-default"
                >
                  <summary className="cursor-pointer p-2 text-body-small text-muted">
                    {KIND_LABELS.tool} · {sender.label}
                  </summary>
                  <pre className="overflow-x-auto whitespace-pre-wrap break-words p-2 text-body-small text-default">
                    {message.content}
                  </pre>
                </details>
              );
            }
            const isUser = sender.relation === 'user';
            return (
              <div
                key={message.id}
                data-testid="swarm-agent-message"
                data-kind={message.kind}
                data-relation={sender.relation}
                className={cn(
                  'flex max-w-full min-w-0 flex-col gap-1 rounded-large px-3 py-2 text-body-medium text-default',
                  isUser ? 'w-fit' : 'w-full',
                  RELATION_CLASSES[sender.relation],
                )}
              >
                <span className="text-body-small text-muted">
                  {sender.label}
                  {message.kind === 'broadcast' ? ` · ${KIND_LABELS.broadcast}` : ''}
                </span>
                {message.kind === 'system' ? (
                  <span className="whitespace-pre-wrap break-words">{message.content}</span>
                ) : (
                  <MarkdownLite text={message.content} />
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2 border-t border-muted p-2">
        <textarea
          data-testid="swarm-agent-input"
          aria-label={`Send message to ${agent.name}`}
          placeholder={`Send message to ${agent.name}`}
          value={draft}
          rows={1}
          disabled={disabled}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          className="min-h-8 min-w-0 flex-1 resize-none rounded-small border border-muted bg-default px-2 py-1 text-body-ui text-default outline-none"
        />
        <button
          type="button"
          data-testid="swarm-agent-send"
          disabled={disabled || draft.trim().length === 0}
          onClick={submit}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-small bg-control-transparent-selected px-3 text-body-ui font-semibold text-default hover:bg-control-transparent-hover"
        >
          Send
        </button>
      </div>
    </div>
  );
}

export default SwarmAgentChat;
